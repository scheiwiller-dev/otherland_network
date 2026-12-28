/**
 * Bridge legacy per-khet behaviors into unified interaction points.
 * Existing saved worlds keep working; the Behaviors inspector stays compatible.
 */
import { normalizeBehavior, serializeBehaviorList } from '../behaviors/definition.js';
import {
    DEFAULT_LOCAL_OFFSET,
    defaultLabelForAction,
    normalizeInteractionPoint,
    serializeInteractionPointList,
} from './definition.js';

export function interactionPointFromBehavior(behavior) {
    const item = normalizeBehavior(behavior);
    if (!item.khetId || item.type === 'none') return null;
    const action = {
        kind: 'behavior',
        behaviorType: item.type,
        doorMotion: item.doorMotion,
        autoCloseMs: item.autoCloseMs,
        lightIds: item.lightIds,
        lightGroup: item.lightGroup,
        seatHeight: item.seatHeight,
        seatFacing: item.seatFacing,
        targetPosition: item.targetPosition,
        targetRotation: item.targetRotation,
        title: item.title,
        text: item.text,
        behaviorTrigger: item.trigger,
    };
    return normalizeInteractionPoint({
        id: `legacy-${item.khetId}`.slice(0, 40),
        khetId: item.khetId,
        label: defaultLabelForAction(action),
        localOffset: DEFAULT_LOCAL_OFFSET,
        range: 2.0,
        trigger: item.type === 'teleport_pad' && item.trigger === 'step' ? 'proximity_enter' : 'use',
        action,
    });
}

export function migrateBehaviorsToInteractionPoints(behaviors = []) {
    return serializeInteractionPointList(
        serializeBehaviorList(behaviors).map(interactionPointFromBehavior).filter(Boolean),
    );
}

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

export function behaviorsFromInteractionPoints(points = []) {
    const byKhet = new Map();
    for (const point of serializeInteractionPointList(points)) {
        const behavior = behaviorFromInteractionPoint(point);
        if (!behavior || byKhet.has(behavior.khetId)) continue;
        byKhet.set(behavior.khetId, behavior);
    }
    return serializeBehaviorList([...byKhet.values()]);
}

export function mergeInteractionPointsWithBehaviors(points = [], behaviors = []) {
    const list = serializeInteractionPointList(points);
    if (list.length) return list;
    return migrateBehaviorsToInteractionPoints(behaviors);
}

export function upsertBehaviorInteractionPoint(points = [], behavior) {
    const nextBehavior = normalizeBehavior(behavior);
    const remaining = serializeInteractionPointList(points).filter((point) => {
        if (point.khetId !== nextBehavior.khetId) return true;
        return point.action.kind !== 'behavior';
    });
    if (nextBehavior.type === 'none') return remaining;
    const previous = serializeInteractionPointList(points).find((point) => (
        point.khetId === nextBehavior.khetId && point.action.kind === 'behavior'
    ));
    const created = interactionPointFromBehavior(nextBehavior);
    if (created && previous?.persistState) created.persistState = true;
    return serializeInteractionPointList([...remaining, created]);
}
