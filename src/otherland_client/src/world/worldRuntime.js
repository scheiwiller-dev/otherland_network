/** Stateful TreeHouse and user-node lifecycle. Cycle-costing calls stay on menu actions and join checks. */
import { nodeSettings } from '../runtime/nodeState.js';
import { loadTreehouseLifecycle, saveTreehouseLifecycle } from '../storage/treehouseStore.js';
import {
    GRACE_MINUTES,
    WORLD_PHASE,
    defaultLifecycle,
    formatCountdown,
    graceNs,
    lifecycleFromCanister,
    liveJoinAllowed,
    liveJoinBlockMessage,
    normalizeLifecycle,
    remainingMs,
    settleLifecycle,
    visitorMaintenanceAction,
} from './worldLifecycle.js';
import { createLogger } from '../utils/logger.js';
import { localE2eGraceSeconds } from '../network/localDevOverrides.js';

const log = createLogger('worldRuntime');

let lifecycle = defaultLifecycle();
let tickTimer = null;
let listeners = new Set();
const nodeLifecycleById = new Map();
let ejectingVisitor = false;

/**
 * Remember node lifecycle.
 * @param {boolean} canisterId
 * @param {*} next
 * @returns {*}
 */
export function rememberNodeLifecycle(canisterId, next) {
    if (!canisterId) return;
    nodeLifecycleById.set(canisterId, normalizeLifecycle(next));
}

/**
 * Known node lifecycle.
 * @param {boolean} canisterId
 * @returns {*}
 */
export function knownNodeLifecycle(canisterId) {
    return nodeLifecycleById.get(canisterId) || null;
}

function isTreehouseHost() {
    return nodeSettings.nodeType === 0;
}

function isNetworkNode() {
    return nodeSettings.nodeType === 2 || nodeSettings.nodeType === 3;
}

/**
 * Current lifecycle.
 * @returns {*}
 */
export function currentLifecycle() {
    return normalizeLifecycle(lifecycle);
}

/**
 * On lifecycle change.
 * @param {*} handler
 * @returns {*}
 */
export function onLifecycleChange(handler) {
    if (typeof handler === 'function') listeners.add(handler);
    return () => listeners.delete(handler);
}

function emit() {
    const snapshot = currentLifecycle();
    for (const handler of listeners) {
        try { handler(snapshot); } catch (error) { log.warn('Lifecycle listener failed', error); }
    }
    updateBanner();
}

function setLifecycle(next, { persistTreehouse = false, broadcast = false } = {}) {
    lifecycle = normalizeLifecycle(next);
    if (persistTreehouse && isTreehouseHost()) {
        saveTreehouseLifecycle(lifecycle);
    }
    emit();
    if (broadcast) {
        broadcastLifecycle();
    }
    if (isNetworkNode() && nodeSettings.nodeId) {
        rememberNodeLifecycle(nodeSettings.nodeId, lifecycle);
    }
    syncTicker();
}

async function peerMesh() {
    const { online } = await import('../network/peermesh.js');
    return online;
}

/**
 * Live user count.
 * @returns {Promise<number>}
 * Side effect: Calls a canister actor.
 */
export async function liveUserCount() {
    if (isNetworkNode()) {
        try {
            const { getUserNodeActor } = await import('../nodes/nodeManager.js');
            const actor = await getUserNodeActor();
            if (actor?.getLivePlayerCount) {
                const count = await actor.getLivePlayerCount();
                return Number(count) || 0;
            }
            if (actor?.getSessionPlayers) {
                const players = await actor.getSessionPlayers();
                return Array.isArray(players) ? players.length : 0;
            }
        } catch (error) {
            log.warn('Could not read live player count', error);
        }
        return 0;
    }
    try {
        const online = await peerMesh();
        return online?.connectedPeers?.size || 0;
    } catch {
        return 0;
    }
}

/**
 * Refresh lifecycle.
 * @returns {Promise<*>}
 * Side effect: Calls a canister actor.
 */
export async function refreshLifecycle() {
    if (isTreehouseHost()) {
        const stored = settleLifecycle(loadTreehouseLifecycle(), {
            liveCount: await liveUserCount(),
        });
        setLifecycle(stored, { persistTreehouse: true });
        await enforceVisitorMaintenance();
        return currentLifecycle();
    }
    if (nodeSettings.nodeType === 1) {
        await enforceVisitorMaintenance();
        return currentLifecycle();
    }
    if (isNetworkNode()) {
        try {
            const { getUserNodeActor } = await import('../nodes/nodeManager.js');
            const actor = await getUserNodeActor();
            if (actor?.getWorldLifecycle) {
                const remote = lifecycleFromCanister(await actor.getWorldLifecycle());
                setLifecycle(remote);
                await enforceVisitorMaintenance();
                return currentLifecycle();
            }
        } catch (error) {
            log.warn('Could not read world lifecycle', error);
        }
    }
    await enforceVisitorMaintenance();
    return currentLifecycle();
}

function visitorCanStay() {
    if (nodeSettings.nodeType === 0 || nodeSettings.nodeType === 2) return true;
    return Boolean(nodeSettings.canManageWorld);
}

async function enforceVisitorMaintenance() {
    if (ejectingVisitor) return;
    const { userIsInWorld } = await import('../ui/menuEvents.js');
    const action = visitorMaintenanceAction(currentLifecycle(), {
        inWorld: Boolean(userIsInWorld),
        canStay: visitorCanStay(),
    });
    if (action !== 'eject') return;
    ejectingVisitor = true;
    try {
        await returnLiveUserToMenu('This world is now in Maintenance.');
    } finally {
        ejectingVisitor = false;
    }
}

/**
 * Apply remote lifecycle.
 * @param {object} raw
 * @returns {void}
 */
export function applyRemoteLifecycle(raw) {
    setLifecycle(lifecycleFromCanister(raw) || normalizeLifecycle(raw));
}

async function broadcastLifecycle() {
    try {
        const online = await peerMesh();
        if (online?.send) {
            online.send('world-lifecycle', currentLifecycle());
        }
    } catch (error) {
        log.warn('Could not broadcast world lifecycle', error);
    }
}

function updateBanner() {
    if (typeof document === 'undefined') return;
    const banner = document.getElementById('world-lifecycle-banner');
    if (!banner) return;
    const mainMenu = document.getElementById('main-menu');
    const menuOpen = Boolean(
        document.body?.classList.contains('main-menu-open')
        || (mainMenu && mainMenu.style.display === 'flex'),
    );
    if (menuOpen) {
        banner.classList.add('hidden');
        banner.style.display = 'none';
        banner.textContent = '';
        return;
    }
    const state = currentLifecycle();
    if (state.phase === WORLD_PHASE.EJECTING) {
        banner.classList.remove('hidden');
        banner.style.display = 'block';
        banner.textContent = `This world is entering maintenance. Returning to the menu in ${formatCountdown(remainingMs(state))}.`;
        return;
    }
    if (state.phase === WORLD_PHASE.EDITING) {
        banner.classList.remove('hidden');
        banner.style.display = 'block';
        banner.textContent = 'This world is in Maintenance. Live visitors cannot join.';
        return;
    }
    banner.classList.add('hidden');
    banner.style.display = 'none';
    banner.textContent = '';
}

function syncTicker() {
    if (tickTimer) {
        clearInterval(tickTimer);
        tickTimer = null;
    }
    if (currentLifecycle().phase !== WORLD_PHASE.EJECTING) return;
    if (typeof setInterval !== 'function') return;
    tickTimer = setInterval(() => {
        tickLifecycle().catch((error) => log.warn('Lifecycle tick failed', error));
    }, 1000);
}

/**
 * Tick lifecycle.
 * @returns {Promise<*>}
 */
export async function tickLifecycle() {
    const liveCount = await liveUserCount();
    const settled = settleLifecycle(currentLifecycle(), { liveCount });
    if (settled.phase === WORLD_PHASE.EJECTING) {
        emit();
        return settled;
    }
    if (currentLifecycle().phase === WORLD_PHASE.EJECTING && settled.phase === WORLD_PHASE.EDITING) {
        if (visitorCanStay()) await finishEject();
        else {
            setLifecycle({ phase: WORLD_PHASE.EDITING, ejectAt: 0 });
            await enforceVisitorMaintenance();
        }
    }
    return currentLifecycle();
}

async function persistNodeLifecycle(action, ...args) {
    const { getUserNodeActor } = await import('../nodes/nodeManager.js');
    const actor = await getUserNodeActor();
    if (!actor || typeof actor[action] !== 'function') {
        throw new Error('World lifecycle is unavailable on this node.');
    }
    return actor[action](...args);
}

function canisterError(result) {
    if (result && typeof result === 'object' && 'err' in result) return String(result.err);
    return null;
}

/**
 * Flag world editing.
 * @returns {Promise<*>}
 */
export async function flagWorldEditing() {
    if (isNetworkNode()) {
        const result = await persistNodeLifecycle('flagWorldEditing');
        const message = canisterError(result);
        if (message) throw new Error(message);
        setLifecycle(lifecycleFromCanister(result.ok || result), { broadcast: true });
        return currentLifecycle();
    }
    setLifecycle({ phase: WORLD_PHASE.EDITING, ejectAt: 0 }, { persistTreehouse: true, broadcast: true });
    return currentLifecycle();
}

/**
 * Flag world live.
 * @returns {Promise<*>}
 */
export async function flagWorldLive() {
    if (isNetworkNode()) {
        const result = await persistNodeLifecycle('flagWorldLive');
        const message = canisterError(result);
        if (message) throw new Error(message);
        setLifecycle(lifecycleFromCanister(result.ok || result), { broadcast: true });
        return currentLifecycle();
    }
    setLifecycle(defaultLifecycle(), { persistTreehouse: true, broadcast: true });
    return currentLifecycle();
}

/**
 * Begin world eject.
 * @param {Array} minutes
 * @returns {Promise<*>}
 */
export async function beginWorldEject(minutes) {
    if (!GRACE_MINUTES.includes(Number(minutes))) {
        throw new Error('Choose a grace period of 1, 2, 5, 15, 30, or 60 minutes.');
    }
    const liveCount = await liveUserCount();
    if (liveCount <= 0) {
        return flagWorldEditing();
    }
    const overrideSeconds = localE2eGraceSeconds();
    const graceMsValue = overrideSeconds > 0 ? overrideSeconds * 1000 : Number(minutes) * 60 * 1000;
    if (isNetworkNode()) {
        const grace = overrideSeconds > 0
            ? BigInt(overrideSeconds) * 1_000_000_000n
            : graceNs(minutes);
        const result = await persistNodeLifecycle('beginWorldEject', grace);
        const message = canisterError(result);
        if (message) throw new Error(message);
        setLifecycle(lifecycleFromCanister(result.ok || result), { broadcast: true });
        return currentLifecycle();
    }
    setLifecycle({
        phase: WORLD_PHASE.EJECTING,
        ejectAt: Date.now() + graceMsValue,
    }, { persistTreehouse: true, broadcast: true });
    return currentLifecycle();
}

async function ejectLiveUsers() {
    try {
        const online = await peerMesh();
        if (online?.send) {
            online.send('world-lifecycle', { phase: WORLD_PHASE.EDITING, ejectAt: 0, eject: true });
        }
        if (online?.connectedPeers) {
            for (const peerId of [...online.connectedPeers.keys()]) {
                online.kickPeer?.(peerId);
            }
        }
    } catch (error) {
        log.warn('Could not eject PeerJS visitors', error);
    }
}

/**
 * Finish eject.
 * @returns {Promise<*>}
 */
export async function finishEject() {
    await ejectLiveUsers();
    if (isNetworkNode()) {
        try {
            const result = await persistNodeLifecycle('completeWorldEject');
            const message = canisterError(result);
            if (message) {
                await flagWorldEditing();
            } else {
                setLifecycle(lifecycleFromCanister(result.ok || result), { broadcast: true });
            }
        } catch (error) {
            log.warn('Could not complete canister eject', error);
            await flagWorldEditing();
        }
    } else {
        setLifecycle({ phase: WORLD_PHASE.EDITING, ejectAt: 0 }, { persistTreehouse: true, broadcast: true });
    }
    const { userIsInWorld } = await import('../ui/menuEvents.js');
    if (userIsInWorld) {
        await returnLiveUserToMenu('This world is now in Maintenance.');
    }
    return currentLifecycle();
}

/**
 * Clean menu after world exit.
 * @param {*} doc
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function cleanMenuAfterWorldExit(doc = typeof document !== 'undefined' ? document : null) {
    if (!doc) return;
    const mainMenu = doc.getElementById('main-menu');
    const gameMenu = doc.getElementById('game-menu');
    const guiLayer = doc.getElementById('guiLayer');
    const banner = doc.getElementById('world-lifecycle-banner');
    const walkPrompt = doc.getElementById('walk-prompt');
    const hint = doc.getElementById('interactionHint');
    if (gameMenu) gameMenu.style.display = 'none';
    if (guiLayer) guiLayer.style.display = 'none';
    if (mainMenu) mainMenu.style.display = 'flex';
    doc.body?.classList.add('main-menu-open');
    if (banner) {
        banner.classList.add('hidden');
        banner.style.display = 'none';
        banner.textContent = '';
    }
    if (walkPrompt) walkPrompt.classList.add('hidden');
    if (hint) {
        hint.classList.remove('is-visible');
        hint.style.display = 'none';
    }
    const legend = doc.getElementById('live-key-legend');
    if (legend) {
        legend.classList.add('hidden');
        legend.hidden = true;
    }
}

/**
 * Return live user to menu.
 * @param {string} message
 * @returns {Promise<void>}
 */
export async function returnLiveUserToMenu(message) {
    const { showNoticeDialog } = await import('../ui/dialogs.js');
    try {
        const { leaveNetworkSession } = await import('../network/networkSession.js');
        await leaveNetworkSession();
    } catch { /* ignore */ }
    cleanMenuAfterWorldExit();
    const { animator } = await import('./animation.js');
    animator.stop();
    const { setUserIsInWorld } = await import('../ui/menuEvents.js');
    setUserIsInWorld(false);
    try {
        const { refreshAppTopbar } = await import('../ui/appTopbar.js');
        refreshAppTopbar();
    } catch { /* ignore */ }
    updateBanner();
    if (message) {
        await showNoticeDialog({ title: 'World closed', message });
    }
}

/**
 * Assert live join allowed.
 * @returns {Promise<boolean>}
 */
export async function assertLiveJoinAllowed() {
    await refreshLifecycle();
    const state = currentLifecycle();
    if (liveJoinAllowed(state)) return true;
    const { showNoticeDialog } = await import('../ui/dialogs.js');
    await showNoticeDialog({
        title: 'World unavailable',
        message: liveJoinBlockMessage(state) || 'This world is not open for live visitors.',
    });
    return false;
}

/**
 * Start lifecycle broadcast listener.
 * @returns {void}
 */
export function startLifecycleBroadcastListener() {
    onLifecycleChange(() => {});
    updateBanner();
}

/**
 * Handle lifecycle peer message.
 * @param {*} value
 * @returns {Promise<*>}
 */
export async function handleLifecyclePeerMessage(value) {
    applyRemoteLifecycle(value);
    const state = currentLifecycle();
    const { userIsInWorld } = await import('../ui/menuEvents.js');
    if (!userIsInWorld) return;
    if (visitorCanStay()) return;
    if (value?.eject || visitorMaintenanceAction(state, { inWorld: true, canStay: false }) === 'eject') {
        await returnLiveUserToMenu('This world is now in Maintenance.');
    }
}
