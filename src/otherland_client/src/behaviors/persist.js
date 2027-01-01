import { loadTreehouseBehaviors, saveTreehouseBehaviors } from '../storage/treehouseStore.js';
import { behaviorFromCanister, behaviorToCanister, serializeBehaviorList } from './definition.js';

/**
 * Load behaviors for node.
 * @param {object} options Fields: nodeType, storage, peerBehaviors, getActor.
 * @returns {Promise<void>}
 */
export async function loadBehaviorsForNode({
    nodeType,
    storage = globalThis.localStorage,
    peerBehaviors = [],
    getActor = null,
} = {}) {
    if (nodeType === 0) return serializeBehaviorList(loadTreehouseBehaviors(storage));
    if (nodeType === 1) return serializeBehaviorList(peerBehaviors);
    if (typeof getActor === 'function') {
        try {
            const actor = await getActor();
            if (actor?.getObjectBehaviors) {
                const remote = await actor.getObjectBehaviors();
                return serializeBehaviorList((remote || []).map(behaviorFromCanister));
            }
        } catch {
            return [];
        }
    }
    return [];
}

/**
 * Persist behaviors for node.
 * @param {Array} behaviors
 * @param {object} options Fields: nodeType, canBuild, storage, getActor.
 * @returns {Promise<void>}
 */
export async function persistBehaviorsForNode(behaviors, {
    nodeType,
    canBuild = false,
    storage = globalThis.localStorage,
    getActor = null,
} = {}) {
    const list = serializeBehaviorList(behaviors);
    try {
        const { online } = await import('../network/peermesh.js');
        online?.send?.('behaviorlist', list);
    } catch { /* peer sync is best-effort */ }
    if (nodeType === 0) {
        saveTreehouseBehaviors(list, storage);
        return { ok: true, behaviors: list };
    }
    const canWriteNode = nodeType === 2 || (nodeType === 3 && canBuild);
    if (!canWriteNode) return { ok: true, behaviors: list, skipped: true };
    if (typeof getActor !== 'function') return { ok: false, error: 'Not connected to a node' };
    try {
        const actor = await getActor();
        if (!actor?.setObjectBehaviors) return { ok: false, error: 'This node cannot store behaviors yet.' };
        const result = await actor.setObjectBehaviors(list.map(behaviorToCanister));
        if (result && typeof result === 'object' && 'err' in result) {
            return { ok: false, error: result.err };
        }
        return { ok: true, behaviors: list };
    } catch (error) {
        return { ok: false, error: error?.message || 'Failed to save behaviors' };
    }
}
