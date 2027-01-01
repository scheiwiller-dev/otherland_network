/**
 * Derive executable per-khet behaviors from unified interaction points.
 * Interaction points are the authored model; behaviorRuntime still runs doors,
 * switches, seats, pads, and signs from the derived records.
 */
import { normalizeBehavior, serializeBehaviorList } from '../behaviors/definition.js';
import {
    normalizeInteractionPoint,
    serializeInteractionPointList,
} from './definition.js';

/**
 * Behavior from interaction point.
 * @param {*} point
 * @returns {*|null}
 */
export function behaviorFromInteractionPoint(point) {
    const item = normalizeInteractionPoint(point);
    if (item.action.kind !== 'behavior') return null;
    return normalizeBehavior({
        khetId: item.khetId,
        type: item.action.behaviorType,
        doorMotion: item.action.doorMotion,
        autoCloseMs: item.action.autoCloseMs,
        lightIds: item.action.lightIds,
        lightGroup: item.action.lightGroup,
        seatHeight: item.action.seatHeight,
        seatFacing: item.action.seatFacing,
        targetPosition: item.action.targetPosition,
        targetRotation: item.action.targetRotation,
        title: item.action.title,
        text: item.action.text,
        trigger: item.trigger === 'proximity_enter' || item.action.behaviorTrigger === 'step' ? 'step' : 'click',
    });
}

/**
 * Behaviors from interaction points.
 * @param {Array} points
 * @returns {*}
 */
export function behaviorsFromInteractionPoints(points = []) {
    const byKhet = new Map();
    for (const point of serializeInteractionPointList(points)) {
        const behavior = behaviorFromInteractionPoint(point);
        if (!behavior || byKhet.has(behavior.khetId)) continue;
        byKhet.set(behavior.khetId, behavior);
    }
    return serializeBehaviorList([...byKhet.values()]);
}
