import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    mergeWorldStateEntries,
    objectStateFromWorldState,
    serializeWorldStateList,
    worldStateFromCanister,
    worldStateFromObjectState,
    worldStateToCanister,
} from './worldState.js';
import {
    loadTreehouseWorldState,
    saveTreehouseWorldState,
    treehouseWorldStateKey,
} from '../storage/treehouseStore.js';

vi.mock('../runtime/nodeState.js', () => ({
    nodeSettings: { nodeType: 0, canInteract: true, canBuild: true },
}));
vi.mock('./emitRuntime.js', () => ({
    interactionEmitRuntime: {
        states: new Map(),
        stateFor(khetId) {
            if (!this.states.has(khetId)) {
                this.states.set(khetId, {
                    luminosityOn: false,
                    intensity: 1.5,
                    color: '#ffd9a0',
                    visible: true,
                    doorOpen: false,
                    lightOn: true,
                });
            }
            return this.states.get(khetId);
        },
        applyStates: vi.fn(function applyStates(list) {
            for (const item of list || []) this.states.set(item.khetId, { ...item });
        }),
        restoreAuthoredDefaults: vi.fn(async function restoreAuthoredDefaults() {
            this.states.clear();
            this.reset();
        }),
        reset: vi.fn(),
    },
}));
vi.mock('../runtime/behaviors.js', () => ({
    behaviorRuntime: {
        states: new Map(),
        applyStates: vi.fn(),
        resetToAuthoredDefaults: vi.fn(),
    },
}));
vi.mock('../network/peermesh.js', () => ({ online: { send: vi.fn() } }));
vi.mock('../nodes/nodeManager.js', () => ({ getUserNodeActor: vi.fn() }));

import { nodeSettings } from '../runtime/nodeState.js';
import { interactionEmitRuntime } from './emitRuntime.js';
import { worldStateRuntime } from './worldStateRuntime.js';

function memoryStorage(initial = {}) {
    const data = { ...initial };
    return {
        data,
        getItem: (key) => (key in data ? data[key] : null),
        setItem: (key, value) => { data[key] = String(value); },
    };
}

describe('persistent worldState schema and hydration', () => {
    it('normalizes compact entries and hydrates lamp, door, visibility, and customVars', () => {
        const entry = worldStateFromObjectState('lamp-1', {
            luminosityOn: true,
            intensity: 2.2,
            color: '#abcdef',
            visible: false,
            doorOpen: true,
            lightOn: false,
            customVars: { mood: 'dusk' },
        });
        expect(entry.luminosity).toBe(2.2);
        expect(entry.open).toBe(true);
        expect(entry.visible).toBe(false);
        const hydrated = objectStateFromWorldState(entry);
        expect(hydrated.luminosityOn).toBe(true);
        expect(hydrated.intensity).toBe(2.2);
        expect(hydrated.doorOpen).toBe(true);
        expect(hydrated.visible).toBe(false);
        expect(hydrated.customVars).toEqual({ mood: 'dusk' });
        const canister = worldStateToCanister(entry);
        expect(worldStateFromCanister(canister).khetId).toBe('lamp-1');
        expect(serializeWorldStateList([entry, { khetId: '' }])).toHaveLength(1);
        expect(mergeWorldStateEntries([entry], [{ khetId: 'lamp-1', luminosity: 0 }])[0].luminosity).toBe(0);
    });
});

describe('TreeHouse and user_node worldState runtime', () => {
    beforeEach(() => {
        nodeSettings.nodeType = 0;
        nodeSettings.canInteract = true;
        nodeSettings.canBuild = true;
        worldStateRuntime.resetMemory();
        worldStateRuntime.nodeWrites = 0;
        worldStateRuntime.storageWrites = 0;
        worldStateRuntime.flushMs = 1800;
        interactionEmitRuntime.states.clear();
        interactionEmitRuntime.applyStates.mockClear();
        vi.useFakeTimers();
    });

    afterEach(() => {
        worldStateRuntime.clearTimer();
        vi.useRealTimers();
    });

    it('saves TreeHouse worldState locally and restores it after a simulated reload', async () => {
        const storage = memoryStorage();
        interactionEmitRuntime.stateFor('lamp-1').luminosityOn = true;
        interactionEmitRuntime.stateFor('lamp-1').intensity = 1.8;
        const saved = await worldStateRuntime.notePersistentChange({
            khetIds: ['lamp-1'],
            persistState: true,
            emitRuntime: interactionEmitRuntime,
            storage,
            nodeType: 0,
        });
        expect(saved.persisted).toBe(true);
        expect(loadTreehouseWorldState(storage)[0].khetId).toBe('lamp-1');
        expect(storage.data[treehouseWorldStateKey()]).toBeTruthy();

        worldStateRuntime.resetMemory();
        const restored = await worldStateRuntime.load({ nodeType: 0, storage });
        expect(restored).toHaveLength(1);
        expect(restored[0].luminosity).toBe(1.8);
        await worldStateRuntime.applyToScene(restored);
        expect(interactionEmitRuntime.applyStates).toHaveBeenCalled();
    });

    it('gives joining TreeHouse guests the host persisted snapshot', async () => {
        const hostState = [{
            khetId: 'door-1',
            open: true,
            visible: true,
            luminosity: 0,
            lightOn: true,
            customVars: [],
        }];
        const loaded = await worldStateRuntime.load({
            nodeType: 1,
            peerWorldState: hostState,
        });
        expect(loaded[0].open).toBe(true);
        const guestWrite = await worldStateRuntime.notePersistentChange({
            khetIds: ['door-1'],
            persistState: true,
            nodeType: 1,
            emitRuntime: interactionEmitRuntime,
        });
        expect(guestWrite.reason).toBe('treehouse-guest');
    });

    it('lets the TreeHouse host persist a friend-triggered persistState interaction', async () => {
        const storage = memoryStorage();
        interactionEmitRuntime.stateFor('lamp-1').luminosityOn = true;
        const result = await worldStateRuntime.notePersistentChange({
            khetIds: ['lamp-1'],
            persistState: true,
            fromRemote: true,
            nodeType: 0,
            storage,
            emitRuntime: interactionEmitRuntime,
        });
        expect(result.persisted).toBe(true);
        expect(loadTreehouseWorldState(storage)[0].khetId).toBe('lamp-1');
    });

    it('coalesces rapid user_node persistState writes into one batched update', async () => {
        const setWorldStateBatch = vi.fn(async () => ({ ok: null }));
        const getActor = async () => ({ setWorldStateBatch });
        nodeSettings.nodeType = 2;
        interactionEmitRuntime.stateFor('lamp-1').luminosityOn = true;
        await worldStateRuntime.notePersistentChange({
            khetIds: ['lamp-1'],
            persistState: true,
            nodeType: 2,
            getActor,
            emitRuntime: interactionEmitRuntime,
        });
        interactionEmitRuntime.stateFor('lamp-1').luminosityOn = false;
        await worldStateRuntime.notePersistentChange({
            khetIds: ['lamp-1'],
            persistState: true,
            nodeType: 2,
            getActor,
            emitRuntime: interactionEmitRuntime,
        });
        expect(setWorldStateBatch).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1800);
        expect(setWorldStateBatch).toHaveBeenCalledTimes(1);
        expect(setWorldStateBatch.mock.calls[0][0]).toHaveLength(1);
        expect(worldStateRuntime.nodeWrites).toBe(1);
    });

    it('makes zero backend and localStorage writes for ephemeral interactions', async () => {
        const storage = memoryStorage();
        const setWorldStateBatch = vi.fn(async () => ({ ok: null }));
        const ephemeralTreehouse = await worldStateRuntime.notePersistentChange({
            khetIds: ['lamp-1'],
            persistState: false,
            nodeType: 0,
            storage,
            emitRuntime: interactionEmitRuntime,
        });
        expect(ephemeralTreehouse.persisted).toBe(false);
        expect(loadTreehouseWorldState(storage)).toEqual([]);
        expect(worldStateRuntime.storageWrites).toBe(0);

        nodeSettings.nodeType = 2;
        const ephemeralNode = await worldStateRuntime.notePersistentChange({
            khetIds: ['lamp-1'],
            persistState: false,
            nodeType: 2,
            getActor: async () => ({ setWorldStateBatch }),
            emitRuntime: interactionEmitRuntime,
        });
        expect(ephemeralNode.persisted).toBe(false);
        await vi.advanceTimersByTimeAsync(2000);
        expect(setWorldStateBatch).not.toHaveBeenCalled();
        expect(worldStateRuntime.nodeWrites).toBe(0);
    });

    it('hydrates luminosity, door, visibility, and customVars on world load', async () => {
        const storage = memoryStorage();
        saveTreehouseWorldState([{
            khetId: 'lamp-1',
            luminosity: 2.5,
            emissiveColor: '#ffd9a0',
            open: false,
            visible: false,
            lightOn: true,
            customVars: [['scene', 'night']],
        }, {
            khetId: 'door-1',
            open: true,
            visible: true,
            lightOn: true,
            customVars: [],
        }], storage);
        const loaded = await worldStateRuntime.load({ nodeType: 0, storage });
        await worldStateRuntime.applyToScene(loaded);
        const applied = interactionEmitRuntime.applyStates.mock.calls[0][0];
        const lamp = applied.find((item) => item.khetId === 'lamp-1');
        const door = applied.find((item) => item.khetId === 'door-1');
        expect(lamp.luminosityOn).toBe(true);
        expect(lamp.intensity).toBe(2.5);
        expect(lamp.visible).toBe(false);
        expect(lamp.customVars).toEqual({ scene: 'night' });
        expect(door.doorOpen).toBe(true);
        expect(worldStateRuntime.customVarsFor('lamp-1')).toEqual({ scene: 'night' });
    });

    it('re-queues dirty user_node state after a transient flush failure', async () => {
        const setWorldStateBatch = vi.fn()
            .mockRejectedValueOnce(new Error('Failed to fetch'))
            .mockRejectedValueOnce(new Error('Failed to fetch'))
            .mockRejectedValueOnce(new Error('Failed to fetch'))
            .mockRejectedValueOnce(new Error('Failed to fetch'))
            .mockResolvedValue({ ok: null });
        const getActor = async () => ({ setWorldStateBatch });
        nodeSettings.nodeType = 2;
        interactionEmitRuntime.stateFor('lamp-1').luminosityOn = true;
        await worldStateRuntime.notePersistentChange({
            khetIds: ['lamp-1'],
            persistState: true,
            nodeType: 2,
            getActor,
            emitRuntime: interactionEmitRuntime,
        });
        const flushPromise = worldStateRuntime.flush({ nodeType: 2, getActor });
        await vi.advanceTimersByTimeAsync(250 + 500 + 1000);
        const failed = await flushPromise;
        expect(failed.ok).toBe(false);
        expect(worldStateRuntime.dirty.size).toBe(1);

        const recovered = await worldStateRuntime.flush({ nodeType: 2, getActor });
        expect(recovered.ok).toBe(true);
        expect(worldStateRuntime.dirty.size).toBe(0);
    });

    it('does not keep retrying a permanent worldState permission error', async () => {
        const setWorldStateBatch = vi.fn(async () => ({ err: 'Unauthorized' }));
        const getActor = async () => ({ setWorldStateBatch });
        nodeSettings.nodeType = 2;
        interactionEmitRuntime.stateFor('lamp-1').luminosityOn = true;
        await worldStateRuntime.notePersistentChange({
            khetIds: ['lamp-1'],
            persistState: true,
            nodeType: 2,
            getActor,
            emitRuntime: interactionEmitRuntime,
        });
        const result = await worldStateRuntime.flush({ nodeType: 2, getActor });
        expect(result.ok).toBe(false);
        expect(result.retrying).toBe(false);
        expect(setWorldStateBatch).toHaveBeenCalledTimes(1);
        expect(worldStateRuntime.dirty.size).toBe(1);
        await vi.advanceTimersByTimeAsync(5000);
        expect(setWorldStateBatch).toHaveBeenCalledTimes(1);
    });
});
