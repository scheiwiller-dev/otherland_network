import { describe, expect, it } from 'vitest';
import {
    clampInteractionRange,
    interactionActionChangesWorld,
    interactionPointFromCanister,
    interactionPointToCanister,
    normalizeInteractionPoint,
    serializeInteractionPointList,
} from './definition.js';
import {
    behaviorFromInteractionPoint,
    behaviorsFromInteractionPoints,
    mergeInteractionPointsWithBehaviors,
    migrateBehaviorsToInteractionPoints,
} from './migrate.js';

describe('interaction point schema', () => {
    it('normalizes defaults, clamps range, and keeps structured actions', () => {
        const point = normalizeInteractionPoint({
            khetId: 'door-1',
            label: 'Open door',
            range: 99,
            action: { kind: 'behavior', behaviorType: 'door', doorMotion: 'slide' },
        });
        expect(point.id).toBeTruthy();
        expect(point.localOffset).toEqual([0, 1, 0.45]);
        expect(point.range).toBe(15);
        expect(point.trigger).toBe('use');
        expect(point.action.kind).toBe('behavior');
        expect(point.action.behaviorType).toBe('door');
        expect(point.action.doorMotion).toBe('slide');
        expect(point.persistState).toBe(false);
        expect(clampInteractionRange(0.1)).toBe(0.5);
    });

    it('round-trips persistState through canister records and defaults missing values to ephemeral', () => {
        const persisted = normalizeInteractionPoint({
            id: 'ip-lamp',
            khetId: 'lamp-1',
            persistState: true,
            action: { kind: 'emit', event: 'toggle_emissive', targetKhetId: 'lamp-1' },
        });
        expect(persisted.persistState).toBe(true);
        const canister = interactionPointToCanister(persisted);
        expect(canister.persistState).toEqual([true]);
        expect(interactionPointFromCanister(canister).persistState).toBe(true);
        expect(interactionPointFromCanister({
            ...canister,
            persistState: [],
        }).persistState).toBe(false);
        expect(normalizeInteractionPoint({ khetId: 'door-1' }).persistState).toBe(false);
    });

    it('serializes emit and reserved script actions without dropping payload', () => {
        const emit = normalizeInteractionPoint({
            id: 'ip-emit',
            khetId: 'switch-1',
            action: { kind: 'emit', event: 'toggle', targetGroup: 'lamps', payload: { on: true } },
        });
        expect(emit.action).toMatchObject({ kind: 'emit', event: 'toggle', targetGroup: 'lamps' });
        expect(emit.action.payload).toEqual({ on: true });
        const glow = normalizeInteractionPoint({
            id: 'ip-glow',
            khetId: 'switch-1',
            action: { kind: 'emit', event: 'toggle_emissive', targetKhetId: 'lamp-1', payload: { intensity: 9 } },
        });
        expect(glow.action.payload.intensity).toBe(5);
        expect(glow.action.payload.color).toBe('#ffd9a0');
        const script = normalizeInteractionPoint({
            id: 'ip-script',
            khetId: 'npc-1',
            action: { kind: 'script', handler: 'greet', payload: { tone: 'warm' } },
        });
        expect(script.action.kind).toBe('script');
        expect(script.action.handler).toBe('greet');
        const roundTrip = interactionPointFromCanister(interactionPointToCanister(script));
        expect(roundTrip.action.kind).toBe('script');
        expect(roundTrip.action.handler).toBe('greet');
        expect(roundTrip.action.payload).toEqual({ tone: 'warm' });
    });

    it('drops invalid duplicates and reports world-changing actions', () => {
        const list = serializeInteractionPointList([
            { id: 'a', khetId: 'k1', action: { kind: 'behavior', behaviorType: 'seat' } },
            { id: 'a', khetId: 'k1', action: { kind: 'behavior', behaviorType: 'door' } },
            { id: 'b', khetId: '', action: { kind: 'emit', event: 'x' } },
        ]);
        expect(list).toHaveLength(1);
        expect(interactionActionChangesWorld({ kind: 'behavior', behaviorType: 'info_sign' })).toBe(false);
        expect(interactionActionChangesWorld({ kind: 'behavior', behaviorType: 'door' })).toBe(true);
        expect(interactionActionChangesWorld({ kind: 'script', handler: 'x' })).toBe(true);
    });
});

describe('legacy behavior compatibility', () => {
    it('migrates saved behaviors into interaction points and back', () => {
        const behaviors = [
            { khetId: 'door-1', type: 'door', doorMotion: 'swing' },
            { khetId: 'pad-1', type: 'teleport_pad', trigger: 'step', targetPosition: [1, 0, 2] },
        ];
        const points = migrateBehaviorsToInteractionPoints(behaviors);
        expect(points).toHaveLength(2);
        expect(points[0].action.behaviorType).toBe('door');
        expect(points[0].trigger).toBe('use');
        expect(points[1].trigger).toBe('proximity_enter');
        expect(behaviorFromInteractionPoint(points[0]).type).toBe('door');
        expect(behaviorsFromInteractionPoints(points).map((item) => item.khetId)).toEqual(['door-1', 'pad-1']);
    });

    it('keeps explicit interaction points and only migrates when none exist', () => {
        const existing = [{ id: 'custom', khetId: 'lamp-1', label: 'Toggle light', action: { kind: 'behavior', behaviorType: 'light_switch' } }];
        expect(mergeInteractionPointsWithBehaviors(existing, [{ khetId: 'door-1', type: 'door' }])).toHaveLength(1);
        expect(mergeInteractionPointsWithBehaviors([], [{ khetId: 'door-1', type: 'door' }])[0].khetId).toBe('door-1');
    });
});
