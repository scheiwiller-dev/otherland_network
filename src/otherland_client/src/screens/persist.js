/**
 * Load and save lightweight screen metadata for TreeHouse, PeerJS guests, and user nodes.
 */
import { loadTreehouseScreens, saveTreehouseScreens } from '../storage/treehouseStore.js';
import { serializeScreenList, screenFromCanister, screenToCanister } from './definition.js';

/**
 * Screens for peer sync.
 * @param {Array} screens
 * @returns {*}
 */
export function screensForPeerSync(screens) {
    return serializeScreenList(screens);
}

/**
 * Apply peer screen list.
 * @param {*} value
 * @returns {*}
 */
export function applyPeerScreenList(value) {
    return serializeScreenList(Array.isArray(value) ? value : []);
}

/**
 * Load screens for node.
 * @param {object} options Fields: nodeType, storage, peerScreens, getActor.
 * @returns {Promise<void>}
 */
export async function loadScreensForNode({
    nodeType,
    storage = globalThis.localStorage,
    peerScreens = [],
    getActor = null,
} = {}) {
    if (nodeType === 0) return serializeScreenList(loadTreehouseScreens(storage));
    if (nodeType === 1) return applyPeerScreenList(peerScreens);
    if (typeof getActor === 'function') {
        try {
            const actor = await getActor();
            if (actor?.getAllScreens) {
                const remote = await actor.getAllScreens();
                return serializeScreenList((remote || []).map(screenFromCanister));
            }
        } catch {
            return [];
        }
    }
    return [];
}

/**
 * Persist screens for node.
 * @param {Array} screens
 * @param {object} options Fields: nodeType, canBuild, storage, getActor.
 * @returns {Promise<void>}
 */
export async function persistScreensForNode(screens, {
    nodeType,
    canBuild = false,
    storage = globalThis.localStorage,
    getActor = null,
} = {}) {
    const list = serializeScreenList(screens);
    if (nodeType === 0) {
        saveTreehouseScreens(list, storage);
        return { ok: true, screens: list };
    }
    const canWriteNode = nodeType === 2 || (nodeType === 3 && canBuild);
    if (!canWriteNode) return { ok: true, screens: list, skipped: true };
    if (typeof getActor !== 'function') return { ok: false, error: 'Not connected to a node' };
    try {
        const actor = await getActor();
        if (!actor?.setScreens) return { ok: false, error: 'This node cannot store screens yet.' };
        const result = await actor.setScreens(list.map(screenToCanister));
        if (result && typeof result === 'object' && 'err' in result) {
            return { ok: false, error: result.err };
        }
        return { ok: true, screens: list };
    } catch (error) {
        return { ok: false, error: error?.message || 'Failed to save screens' };
    }
}
