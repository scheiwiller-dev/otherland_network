import {
    loadTreehouseBehaviors,
    loadTreehouseInteractions,
    saveTreehouseBehaviors,
    saveTreehouseInteractions,
} from '../storage/treehouseStore.js';
import { behaviorFromCanister, serializeBehaviorList } from '../behaviors/definition.js';
import {
    interactionPointFromCanister,
    interactionPointToCanister,
    serializeInteractionPointList,
} from './definition.js';
import {
    behaviorsFromInteractionPoints,
    mergeInteractionPointsWithBehaviors,
} from './migrate.js';

export async function loadInteractionPointsForNode({
    nodeType,
    storage = globalThis.localStorage,
    peerInteractions = [],
    peerBehaviors = [],
    getActor = null,
} = {}) {
    let points = [];
    let behaviors = [];
    if (nodeType === 0) {
        points = serializeInteractionPointList(loadTreehouseInteractions(storage));
        behaviors = serializeBehaviorList(loadTreehouseBehaviors(storage));
    } else if (nodeType === 1) {
        points = serializeInteractionPointList(peerInteractions);
        behaviors = serializeBehaviorList(peerBehaviors);
    } else if (typeof getActor === 'function') {
        try {
            const actor = await getActor();
            if (actor?.getInteractionPoints) {
                const remote = await actor.getInteractionPoints();
                points = serializeInteractionPointList((remote || []).map(interactionPointFromCanister));
            }
            if (actor?.getObjectBehaviors) {
                const remoteBehaviors = await actor.getObjectBehaviors();
                behaviors = serializeBehaviorList((remoteBehaviors || []).map(behaviorFromCanister));
            }
        } catch {
            return [];
        }
    }
    return mergeInteractionPointsWithBehaviors(points, behaviors);
}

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
