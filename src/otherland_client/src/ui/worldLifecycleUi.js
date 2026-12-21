import { nodeSettings } from '../runtime/nodeState.js';
import { roleCanBuild, roleCanManageWorld } from '../nodeRoles.js';
import { showNoticeDialog, showPickerDialog } from './dialogs.js';
import { openLockedFeature } from './lockedFeature.js';
import {
    GRACE_MINUTES,
    WORLD_PHASE,
} from '../worldLifecycle.js';
import {
    assertLiveJoinAllowed,
    beginWorldEject,
    currentLifecycle,
    finishEject,
    flagWorldEditing,
    flagWorldLive,
    liveUserCount,
    onLifecycleChange,
    refreshLifecycle,
    startLifecycleBroadcastListener,
} from '../worldRuntime.js';
import { refreshNodeRole } from '../networkSession.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('ui/worldLifecycleUi');

function currentRole() {
    if (nodeSettings.nodeType === 0 || nodeSettings.nodeType === 2) return 'owner';
    return nodeSettings.nodeRole || 'user';
}

function canEditWorld() {
    if (nodeSettings.nodeType === 0 || nodeSettings.nodeType === 2) return true;
    return roleCanBuild(currentRole()) || Boolean(nodeSettings.canBuild);
}

function canManageWorld() {
    if (nodeSettings.nodeType === 0 || nodeSettings.nodeType === 2) return true;
    return roleCanManageWorld(currentRole()) || Boolean(nodeSettings.canManageWorld);
}

function setButtonLocked(button, locked) {
    if (!button) return;
    button.classList.toggle('future-update', locked);
    button.setAttribute('aria-disabled', locked ? 'true' : 'false');
}

async function enterEditModeNow() {
    const { enterWorld } = await import('./treehouseControls.js');
    const { enterSceneEditor } = await import('../editor/sceneEditor.js');
    const entered = await enterWorld({ lockPointer: false, editMode: true });
    if (!entered) return false;
    return enterSceneEditor();
}

export async function requestEditWorld() {
    await refreshNodeRole();
    await refreshLifecycle();
    if (!canEditWorld()) {
        openLockedFeature('edit-world');
        return false;
    }
    const liveCount = await liveUserCount();
    const phase = currentLifecycle().phase;
    if (phase === WORLD_PHASE.EDITING) {
        return enterEditModeNow();
    }
    if (liveCount <= 0) {
        try {
            await flagWorldEditing();
        } catch (error) {
            if (!canManageWorld()) {
                log.warn('Builder entering edit on an empty world without flag permission', error);
            } else {
                throw error;
            }
        }
        return enterEditModeNow();
    }
    if (!canManageWorld()) {
        await showNoticeDialog({
            title: 'Edit World',
            message: 'Live visitors are still in this world. An Owner or Administrator must flag the world for Editing first.',
        });
        return false;
    }
    const grace = await showPickerDialog({
        title: 'Force-Eject & Enter Edit Mode',
        message: `${liveCount} live ${liveCount === 1 ? 'user is' : 'users are'} connected. Cancel, or choose a grace period. Live visitors will see a countdown, new joins will be blocked, and Edit Mode unlocks when the timer ends or the last visitor leaves.`,
        cancelLabel: 'Cancel',
        choices: GRACE_MINUTES.map((minutes) => ({
            id: String(minutes),
            label: `${minutes} min`,
        })),
    });
    if (!grace) return false;
    try {
        await beginWorldEject(Number(grace));
        if (currentLifecycle().phase === WORLD_PHASE.EDITING) {
            return enterEditModeNow();
        }
        await showNoticeDialog({
            title: 'Grace period started',
            message: `Live visitors have ${grace} minute${grace === '1' ? '' : 's'} to leave. Edit Mode unlocks when the timer ends or the last live user leaves.`,
        });
        return false;
    } catch (error) {
        await showNoticeDialog({
            title: 'Edit World',
            message: error && error.message ? error.message : String(error),
        });
        return false;
    }
}

export async function requestFlagLive() {
    await refreshNodeRole();
    if (!canManageWorld()) {
        openLockedFeature('flag-live');
        return;
    }
    try {
        await flagWorldLive();
        await showNoticeDialog({
            title: 'World is Live',
            message: 'Live visitors can join this world again.',
        });
        refreshWorldLifecycleButtons();
    } catch (error) {
        await showNoticeDialog({
            title: 'Flag Live',
            message: error && error.message ? error.message : String(error),
        });
    }
}

export async function requestEnterLiveWorld(options) {
    const allowed = await assertLiveJoinAllowed();
    if (!allowed) return false;
    const { enterWorld } = await import('./treehouseControls.js');
    return enterWorld(options);
}

export function refreshWorldLifecycleButtons() {
    const editTreehouse = document.getElementById('edit-treehouse-btn');
    const editNode = document.getElementById('edit-node-btn');
    const flagTreehouse = document.getElementById('flag-treehouse-live-btn');
    const flagNode = document.getElementById('flag-node-live-btn');
    const editing = currentLifecycle().phase === WORLD_PHASE.EDITING;
    if (editTreehouse) {
        editTreehouse.textContent = 'Edit World';
        setButtonLocked(editTreehouse, nodeSettings.nodeType === 0 ? false : !canEditWorld());
    }
    if (editNode) {
        editNode.textContent = 'Edit World';
        const visible = nodeSettings.nodeType === 2 || (nodeSettings.nodeType === 3 && canEditWorld());
        editNode.style.display = visible ? 'block' : 'none';
        setButtonLocked(editNode, visible && !canEditWorld());
    }
    for (const button of [flagTreehouse, flagNode]) {
        if (!button) continue;
        const show = editing && canManageWorld() && (
            button.id === 'flag-treehouse-live-btn'
                ? nodeSettings.nodeType === 0
                : nodeSettings.nodeType === 2 || nodeSettings.nodeType === 3
        );
        button.style.display = show ? 'block' : 'none';
        button.classList.toggle('hidden', !show);
    }
}

export async function returnFromEditMode() {
    const { exitSceneEditor } = await import('../editor/sceneEditor.js');
    exitSceneEditor({ restoreWorld: false });
    const mainMenu = document.getElementById('main-menu');
    const gameMenu = document.getElementById('game-menu');
    const guiLayer = document.getElementById('guiLayer');
    if (gameMenu) gameMenu.style.display = 'none';
    if (guiLayer) guiLayer.style.display = 'none';
    if (mainMenu) mainMenu.style.display = 'flex';
    try {
        const { animator } = await import('../animation.js');
        animator.stop();
    } catch { /* ignore */ }
    try {
        const { leaveNetworkSession } = await import('../networkSession.js');
        await leaveNetworkSession();
    } catch { /* ignore */ }
    const { setUserIsInWorld } = await import('./menuEvents.js');
    setUserIsInWorld(false);
    refreshWorldLifecycleButtons();
}

export function initWorldLifecycleUi() {
    startLifecycleBroadcastListener();
    onLifecycleChange(() => {
        refreshWorldLifecycleButtons();
        if (currentLifecycle().phase === WORLD_PHASE.EDITING) {
            finishEjectIfNeeded();
        }
    });
    refreshLifecycle().then(() => refreshWorldLifecycleButtons()).catch((error) => {
        log.warn('Could not refresh world lifecycle', error);
    });

    const bind = (id, handler) => {
        const button = document.getElementById(id);
        if (!button || button.dataset.lifecycleBound === '1') return;
        button.dataset.lifecycleBound = '1';
        button.addEventListener('click', (event) => {
            if (button.classList.contains('future-update')) {
                event.preventDefault();
                openLockedFeature(id);
                return;
            }
            handler();
        });
    };

    bind('edit-treehouse-btn', () => { requestEditWorld(); });
    bind('edit-node-btn', () => { requestEditWorld(); });
    bind('edit-in-3d-btn', () => { requestEditWorld(); });
    bind('flag-treehouse-live-btn', () => { requestFlagLive(); });
    bind('flag-node-live-btn', () => { requestFlagLive(); });
}

async function finishEjectIfNeeded() {
    // Banner/button refresh only. Actual eject completion is driven by the host ticker.
}
