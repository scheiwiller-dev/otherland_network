import { describe, expect, it, vi } from 'vitest';
import { loadTreehousePortals, saveTreehousePortals } from '../storage/treehouseStore.js';
import { loadPortalsForNode, persistPortalsForNode, portalFromCanister, portalToCanister } from './persist.js';
import { queryDestinationPortals, invalidateDestinationPortalCache } from './destinationQuery.js';

function memoryStorage(initial = {}) {
    const data = { ...initial };
    return {
        getItem: (key) => (key in data ? data[key] : null),
        setItem: (key, value) => { data[key] = String(value); },
    };
}

const sample = {
    id: 'door-1',
    mode: 'door',
    destinationMode: 'fixed',
    position: [1, 1.2, 2],
    rotation: [0, 0, 0],
    openRange: 8,
    closeRange: 10,
    linkedPortalId: null,
    targetNodeId: 'aaaaa-aa',
    targetPortalId: 'exit-9',
    destinationLabel: 'Plaza',
    windowWidth: 1.2,
    windowHeight: 2.2,
    windowOffset: [0, 0, 0],
    hostKhetId: 'khet-door',
};

describe('portal persistence and destination queries', () => {
    it('round-trips targetPortalId through TreeHouse storage and canister records', async () => {
        const canister = portalToCanister(sample);
        expect(canister.targetPortalId).toEqual(['exit-9']);
        expect(portalFromCanister(canister).targetPortalId).toBe('exit-9');
        expect(portalFromCanister({ ...canister, targetPortalId: [] }).targetPortalId).toBe(null);

        const storage = memoryStorage();
        const saved = await persistPortalsForNode([sample], { nodeType: 0, storage });
        expect(saved.ok).toBe(true);
        expect(loadTreehousePortals(storage)[0].targetPortalId).toBe('exit-9');
        expect(await loadPortalsForNode({ nodeType: 0, storage })).toHaveLength(1);

        saveTreehousePortals([], storage);
        const actor = {
            setPortals: vi.fn(async () => ({ ok: null })),
            getPortals: vi.fn(async () => [canister]),
        };
        const remote = await persistPortalsForNode([sample], {
            nodeType: 2,
            getActor: async () => actor,
        });
        expect(remote.ok).toBe(true);
        expect(actor.setPortals).toHaveBeenCalledTimes(1);
        expect(actor.setPortals.mock.calls[0][0][0].targetPortalId).toEqual(['exit-9']);
        const loaded = await loadPortalsForNode({ nodeType: 2, getActor: async () => actor });
        expect(loaded[0].targetPortalId).toBe('exit-9');
    });

    it('persists portal deletion by saving the remaining list', async () => {
        const storage = memoryStorage();
        await persistPortalsForNode([sample, { ...sample, id: 'door-2', targetPortalId: null }], { nodeType: 0, storage });
        await persistPortalsForNode([{ ...sample, id: 'door-2', targetPortalId: null }], { nodeType: 0, storage });
        expect(loadTreehousePortals(storage).map((item) => item.id)).toEqual(['door-2']);
    });

    it('queries destination portals once and falls back when the node is unreachable', async () => {
        invalidateDestinationPortalCache();
        const actor = { getPortals: vi.fn(async () => [portalToCanister({ ...sample, id: 'exit-9', targetPortalId: null })]) };
        const first = await queryDestinationPortals('aaaaa-aa', {
            getActorForNode: async () => actor,
        });
        const second = await queryDestinationPortals('aaaaa-aa', {
            getActorForNode: async () => actor,
        });
        expect(first.ok).toBe(true);
        expect(first.portals[0].id).toBe('exit-9');
        expect(second.portals[0].id).toBe('exit-9');
        expect(actor.getPortals).toHaveBeenCalledTimes(1);

        invalidateDestinationPortalCache('aaaaa-aa');
        const failed = await queryDestinationPortals('aaaaa-aa', {
            getActorForNode: async () => ({ getPortals: async () => { throw new Error('offline'); } }),
        });
        expect(failed.ok).toBe(false);
        expect(failed.portals).toEqual([]);
    });
});
