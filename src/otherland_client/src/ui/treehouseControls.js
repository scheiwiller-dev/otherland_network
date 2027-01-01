import { viewerState, sceneObjects, animationMixers, khetState } from '../runtime/sceneContext.js';
import { worldController } from '../runtime/worldLoader.js';
import { nodeSettings, requestNewCanister, refreshNodeList, getAccessibleCanisters } from '../nodes/nodeManager.js';
import { online } from '../network/peermesh.js';
import { animator } from '../world/animation.js';
import { isTouchDevice } from '../world/movement.js';
import { CANISTER_IDS } from '../nodes/canisterIds.js';
import { enterViewer } from './gameMenu.js';
import { refreshWorldEditButton } from '../editor/sceneEditor.js';
import { getIdentity } from '../identity/user.js';
import { showNoticeDialog } from './dialogs.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('ui/treehouseControls');
let enteringWorld = false;

/**
 * Load the current node scene and enter the 3D viewer.
 * `lockPointer: false` is for the automatic guest entry, which has no click yet.
 * Returns false when the viewer failed to start.
 */
export async function enterWorld({ lockPointer = true, editMode = false } = {}) {
    if (enteringWorld) return false;
    enteringWorld = true;
    try {
        return await enterWorldUnlocked({ lockPointer, editMode });
    } finally {
        enteringWorld = false;
    }
}

async function enterWorldUnlocked({ lockPointer = true, editMode = false } = {}) {
    animator.stop();

    if (viewerState.ready) {
        await viewerState.ready;
    }
    if (!viewerState.scene || !viewerState.controls) {
        log.error('3D viewer is not ready');
        return false;
    }

    if (!editMode) {
        const { assertLiveJoinAllowed } = await import('../world/worldRuntime.js');
        const allowed = await assertLiveJoinAllowed();
        if (!allowed) return false;
    }

    if (nodeSettings.nodeType === 1) {
        const ready = await online.waitForRemoteWorld();
        if (!ready?.ok) {
            await showNoticeDialog({
                title: 'TreeHouse unavailable',
                message: ready?.message || 'Could not load this TreeHouse.',
            });
            return false;
        }
    }

    const { ensureNetworkSession, isNetworkNodeType, refreshNodeRole } = await import('../network/networkSession.js');
    if (isNetworkNodeType()) {
        if (editMode) {
            await refreshNodeRole();
        } else {
            const joined = await ensureNetworkSession();
            if (!joined) return false;
        }
    } else {
        await refreshNodeRole();
    }

    if (!editMode) {
        const { promptJoinAvatar } = await import('./avatarPicker.js');
        const pick = await promptJoinAvatar();
        if (!pick) return false;
    }

    const params = { scene: viewerState.scene, world: viewerState.world, sceneObjects, animationMixers, khetState };
    await worldController.loadScene(params, nodeSettings);

    document.getElementById('main-menu').style.display = 'none';
    if (editMode) {
        const guiLayer = document.getElementById('guiLayer');
        if (guiLayer) guiLayer.style.display = 'none';
        const radar = document.getElementById('presence-radar');
        if (radar) {
            radar.classList.add('hidden');
            radar.style.display = 'none';
        }
    } else if (isTouchDevice) {
        enterViewer();
    } else {
        enterViewer();
        if (lockPointer) {
            const { showWalkPrompt } = await import('./guestEntry.js');
            showWalkPrompt();
        }
    }
    animator.start();
    viewerState.canvas.focus();
    refreshWorldEditButton();
    document.body?.classList.remove('main-menu-open');
    import('./appTopbar.js').then(({ refreshAppTopbar }) => refreshAppTopbar()).catch(() => {});
    return true;
}

function buildShareTreehouseUrl() {
    const origin = window.location.protocol + '//' + window.location.host;
    const params = new URLSearchParams(window.location.search);
    const canisterId = CANISTER_IDS.OTHERLAND_CLIENT || params.get('canisterId');
    const shareParams = new URLSearchParams();
    if (canisterId) {
        shareParams.set('canisterId', canisterId);
    }
    if (online.ownID) {
        shareParams.set('peerId', online.ownID);
    }
    const query = shareParams.toString();
    return query ? `${origin}?${query}` : origin;
}

/** Enter/share/toggle P2P, quick-connect, node list, and friends treehouse controls. */
export function initTreehouseControls() {
    const refreshNodeListBtn = document.getElementById('refresh-node-list-btn');
    if (refreshNodeListBtn) {
        refreshNodeListBtn.addEventListener('click', async () => {
            refreshNodeList();
        });
    }

    const enterNodeBtn = document.getElementById('enter-node-btn');
    if (enterNodeBtn) {
        enterNodeBtn.addEventListener('click', async () => {
            if (!nodeSettings.worldConnected) {
                await showNoticeDialog({
                    title: 'Enter Node',
                    message: 'Connect to a node first, then enter it.',
                });
                return;
            }
            if (nodeSettings.nodeType == 2 || nodeSettings.nodeType == 3) {
                enterWorld();
            }
        });
    }

    const requestCanisterBtn = document.getElementById('request-new-canister');
    if (requestCanisterBtn) {
        requestCanisterBtn.addEventListener('click', async () => {
            const identity = getIdentity();
            if (!identity || identity.getPrincipal().isAnonymous()) {
                await showNoticeDialog({
                    title: 'Create new Node',
                    message: 'Sign in with Internet Identity before creating a node. Your TreeHouse does not need a node.',
                });
                return;
            }
            await requestNewCanister();
            nodeSettings.availableNodes = await getAccessibleCanisters();
            await refreshNodeList();
        });
    }

    const enterTreehouseBtn = document.getElementById('enter-treehouse-btn');
    if (enterTreehouseBtn) {
        enterTreehouseBtn.addEventListener('click', async () => {
            if (!nodeSettings.worldConnected || (nodeSettings.nodeType !== 0 && nodeSettings.nodeType !== 1)) {
                await showNoticeDialog({
                    title: 'Enter TreeHouse',
                    message: 'Connect to a TreeHouse first, then enter it.',
                });
                return;
            }
            enterWorld();
        });
    }

    const joinQuickConnectBtn = document.getElementById('join-quick-connect');
    if (joinQuickConnectBtn) {
        joinQuickConnectBtn.addEventListener('click', async () => {
            const { connectRemoteTreehouseWorld } = await import('../world/worldConnectionRuntime.js');
            await connectRemoteTreehouseWorld(online.remoteID);
        });
    }

    const dismissInviteBtn = document.getElementById('dismiss-treehouse-invite');
    if (dismissInviteBtn) {
        dismissInviteBtn.addEventListener('click', () => {
            online.quickConnect = false;
            online.remoteID = '';
            const card = document.getElementById('quick-connect-invitation');
            if (card) card.style.display = 'none';
            const url = new URL(window.location.href);
            url.searchParams.delete('peerId');
            window.history.replaceState({}, document.title, url.pathname + url.search);
            import('./worldLists.js').then(({ renderWorldLists }) => renderWorldLists()).catch(() => {});
        });
    }

    const enterFriendsTreehouseBtn = document.getElementById('enter-friends-treehouse');
    if (enterFriendsTreehouseBtn) {
        enterFriendsTreehouseBtn.addEventListener('click', async () => {
            if (!nodeSettings.worldConnected || nodeSettings.nodeType !== 1) {
                await showNoticeDialog({
                    title: 'Enter TreeHouse',
                    message: 'Connect to the invited TreeHouse first, then enter it.',
                });
                return;
            }
            enterWorld();
        });
    }

    const resetPeerBtn = document.getElementById('reset-p2p-btn');
    if (resetPeerBtn) {
        resetPeerBtn.addEventListener('click', async () => {
            nodeSettings.togglePeerNetworkAllowed();
        });
    }

    const togglePeerButton = document.getElementById('toggle-p2p-btn');
    if (togglePeerButton) {
        togglePeerButton.addEventListener('click', async () => {
            nodeSettings.togglePeerNetworkAllowed();
        });
    }

    const shareThButton = document.getElementById('share-th-link-btn');
    if (shareThButton) {
        shareThButton.addEventListener('click', async () => {
            navigator.share({
                title: 'Otherland Invite',
                text: 'Come visit my TreeHouse!\u000d\u000d',
                url: buildShareTreehouseUrl(),
            });
        });
    }
}
