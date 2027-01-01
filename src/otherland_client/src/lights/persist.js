import { loadTreehouseLights, saveTreehouseLights } from '../storage/treehouseStore.js';
import { lightFromCanister, lightToCanister, serializeLightList } from './definition.js';

/**
 * Load lights for node.
 * @param {object} options Fields: nodeType, storage, peerLights, getActor.
 * @returns {Promise<void>}
 */
export async function loadLightsForNode({
    nodeType,
    storage = globalThis.localStorage,
    peerLights = [],
    getActor = null,
} = {}) {
    if (nodeType === 0) return serializeLightList(loadTreehouseLights(storage));
    if (nodeType === 1) return serializeLightList(peerLights);
    if (typeof getActor === 'function') {
        try {
            const actor = await getActor();
            if (actor?.getWorldLights) {
                const remote = await actor.getWorldLights();
                return serializeLightList((remote || []).map(lightFromCanister));
            }
        } catch {
            return [];
        }
    }
    return [];
}

/**
 * Persist lights for node.
 * @param {Array} lights
 * @param {object} options Fields: nodeType, canBuild, storage, getActor.
 * @returns {Promise<void>}
 */
export async function persistLightsForNode(lights, {
    nodeType,
    canBuild = false,
    storage = globalThis.localStorage,
    getActor = null,
} = {}) {
    const list = serializeLightList(lights);
    try {
        const { online } = await import('../network/peermesh.js');
        online?.send?.('lightlist', list);
    } catch { /* peer sync is best-effort */ }
    if (nodeType === 0) {
        saveTreehouseLights(list, storage);
        return { ok: true, lights: list };
    }
    const canWriteNode = nodeType === 2 || (nodeType === 3 && canBuild);
    if (!canWriteNode) return { ok: true, lights: list, skipped: true };
    if (typeof getActor !== 'function') return { ok: false, error: 'Not connected to a node' };
    try {
        const actor = await getActor();
        if (!actor?.setWorldLights) return { ok: false, error: 'This node cannot store lights yet.' };
        const result = await actor.setWorldLights(list.map(lightToCanister));
        if (result && typeof result === 'object' && 'err' in result) {
            return { ok: false, error: result.err };
        }
        return { ok: true, lights: list };
    } catch (error) {
        return { ok: false, error: error?.message || 'Failed to save lights' };
    }
}
