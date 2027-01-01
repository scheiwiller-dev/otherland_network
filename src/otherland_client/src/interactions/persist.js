/**
 * Load and persist unified interaction points for TreeHouse, peers, and user nodes.
 * Derived behaviors are written alongside so behaviorRuntime can execute doors and seats.
 */
import {
    loadTreehouseInteractions,
    saveTreehouseBehaviors,
    saveTreehouseInteractions,
} from '../storage/treehouseStore.js';
import {
    interactionPointFromCanister,
    interactionPointToCanister,
    serializeInteractionPointList,
} from './definition.js';
import { behaviorsFromInteractionPoints } from './behaviorBridge.js';

/**
 * Load interaction points for node.
 * @param {object} options Fields: nodeType, storage, peerInteractions, getActor.
 * @returns {Promise<void>}
 */
export async function loadInteractionPointsForNode({
    nodeType,
    storage = globalThis.localStorage,
    peerInteractions = [],
    getActor = null,
} = {}) {
    if (nodeType === 0) return serializeInteractionPointList(loadTreehouseInteractions(storage));
    if (nodeType === 1) return serializeInteractionPointList(peerInteractions);
    if (typeof getActor === 'function') {
        try {
            const actor = await getActor();
            if (actor?.getInteractionPoints) {
                const remote = await actor.getInteractionPoints();
                return serializeInteractionPointList((remote || []).map(interactionPointFromCanister));
            }
        } catch {
            return [];
        }
    }
    return [];
}

/**
 * Persist interaction points for node.
 * @param {Array} points
 * @param {object} options Fields: nodeType, canBuild, storage, getActor.
 * @returns {Promise<void>}
 */
export async function persistInteractionPointsForNode(points, {
    nodeType,
    canBuild = false,
    storage = globalThis.localStorage,
    getActor = null,
} = {}) {
    const list = serializeInteractionPointList(points);
    const behaviors = behaviorsFromInteractionPoints(list);
    try {
        const { online } = await import('../network/peermesh.js');
        online?.send?.('interactionlist', list);
        online?.send?.('behaviorlist', behaviors);
    } catch { /* peer sync is best-effort */ }
    if (nodeType === 0) {
        saveTreehouseInteractions(list, storage);
        saveTreehouseBehaviors(behaviors, storage);
        return { ok: true, interactions: list, behaviors };
    }
    const canWriteNode = nodeType === 2 || (nodeType === 3 && canBuild);
    if (!canWriteNode) return { ok: true, interactions: list, behaviors, skipped: true };
    if (typeof getActor !== 'function') return { ok: false, error: 'Not connected to a node' };
    try {
        const actor = await getActor();
        if (!actor?.setInteractionPoints) return { ok: false, error: 'This node cannot store interaction points yet.' };
        const result = await actor.setInteractionPoints(list.map(interactionPointToCanister));
        if (result && typeof result === 'object' && 'err' in result) {
            return { ok: false, error: result.err };
        }
        if (actor?.setObjectBehaviors) {
            const { behaviorToCanister } = await import('../behaviors/definition.js');
            await actor.setObjectBehaviors(behaviors.map(behaviorToCanister));
        }
        return { ok: true, interactions: list, behaviors };
    } catch (error) {
        return { ok: false, error: error?.message || 'Failed to save interaction points' };
    }
}
