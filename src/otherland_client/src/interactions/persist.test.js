import { describe, expect, it, vi } from 'vitest';
import { loadTreehouseInteractions, saveTreehouseInteractions } from '../storage/treehouseStore.js';
import { interactionPointFromCanister, interactionPointToCanister } from './definition.js';
import { loadInteractionPointsForNode, persistInteractionPointsForNode } from './persist.js';

vi.mock('../network/peermesh.js', () => ({ online: { send: vi.fn() } }));

function memoryStorage(initial = {}) {
    const data = { ...initial };
    return {
        getItem: (key) => (key in data ? data[key] : null),
        setItem: (key, value) => { data[key] = String(value); },
    };
}

const sample = {
    id: 'ip-door',
    khetId: 'door-1',
    label: 'Open door',
    localOffset: [0.4, 1.0, 0.2],
    range: 2,
    trigger: 'use',
    action: { kind: 'behavior', behaviorType: 'door', doorMotion: 'swing' },
};

describe('interaction point persistence', () => {
    it('round-trips TreeHouse interaction points through localStorage', () => {
        const storage = memoryStorage();
        saveTreehouseInteractions([sample], storage);
        expect(loadTreehouseInteractions(storage)[0].label).toBe('Open door');
        saveTreehouseInteractions([], storage);
        expect(loadTreehouseInteractions(storage)).toEqual([]);
    });

    it('converts canister records for behavior, emit, and script kinds', () => {
        const canister = interactionPointToCanister(sample);
        expect(canister.actionKind).toBe('behavior');
        expect(interactionPointFromCanister(canister).action.behaviorType).toBe('door');
        const emit = interactionPointToCanister({
            ...sample,
            id: 'ip-emit',
            action: { kind: 'emit', event: 'ping', targetKhetId: 'lamp-1' },
        });
        expect(interactionPointFromCanister(emit).action.kind).toBe('emit');
        const script = interactionPointToCanister({
            ...sample,
            id: 'ip-script',
            action: { kind: 'script', handler: 'wave' },
        });
        expect(interactionPointFromCanister(script).action.handler).toBe('wave');
        const persisted = interactionPointToCanister({ ...sample, persistState: true });
        expect(interactionPointFromCanister(persisted).persistState).toBe(true);
    });

    it('loads TreeHouse, peer, and node sources and migrates legacy behaviors', async () => {
        const storage = memoryStorage();
        saveTreehouseInteractions([sample], storage);
        expect(await loadInteractionPointsForNode({ nodeType: 0, storage })).toHaveLength(1);
        expect(await loadInteractionPointsForNode({
            nodeType: 1,
            peerInteractions: [sample],
        })).toHaveLength(1);

        const actor = {
            getInteractionPoints: vi.fn(async () => []),
            getObjectBehaviors: vi.fn(async () => [{
                khetId: 'door-1',
                kind: 'door',
                doorMotion: 'swing',
                autoCloseMs: 0,
                lightIds: [],
                lightGroup: '',
                seatHeight: 0.45,
                seatFacing: 0,
                targetPosition: [0, 0, 2],
                targetRotation: [0, 0, 0],
                title: '',
                body: '',
                trigger: 'click',
            }]),
        };
        const migrated = await loadInteractionPointsForNode({ nodeType: 2, getActor: async () => actor });
        expect(migrated).toHaveLength(1);
        expect(migrated[0].action.behaviorType).toBe('door');
    });

    it('persists TreeHouse points and bridged behaviors', async () => {
        const storage = memoryStorage();
        const result = await persistInteractionPointsForNode([sample], { nodeType: 0, storage });
        expect(result.ok).toBe(true);
        expect(loadTreehouseInteractions(storage)).toHaveLength(1);
        expect(JSON.parse(storage.getItem('treehouseBehaviors'))[0].type).toBe('door');
    });
});
