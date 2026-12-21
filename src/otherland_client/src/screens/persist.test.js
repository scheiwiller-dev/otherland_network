import { describe, expect, it, vi } from 'vitest';
import { loadTreehouseScreens, saveTreehouseScreens } from '../storage/treehouseStore.js';
import { serializeScreenList, screenFromCanister, screenToCanister } from './definition.js';
import { applyPeerScreenList, loadScreensForNode, persistScreensForNode, screensForPeerSync } from './persist.js';

function memoryStorage(initial = {}) {
    const data = { ...initial };
    return {
        getItem: (key) => (key in data ? data[key] : null),
        setItem: (key, value) => { data[key] = String(value); },
    };
}

const sample = {
    id: 'screen-1',
    url: 'https://example.com/clip.mp4',
    mode: 'auto',
    title: 'Lobby feed',
    aspect: '16:9',
    position: [1, 1.4, -2],
    rotation: [0, 0.5, 0],
    scale: [1, 1, 1],
    muted: true,
    loop: true,
    autoplay: true,
    interactive: false,
};

describe('screen persistence and sync payloads', () => {
    it('round-trips TreeHouse screens through localStorage', () => {
        const storage = memoryStorage();
        saveTreehouseScreens([sample], storage);
        expect(loadTreehouseScreens(storage)).toEqual([sample]);
        saveTreehouseScreens([], storage);
        expect(loadTreehouseScreens(storage)).toEqual([]);
    });

    it('serializes a PeerJS screenlist without media bytes', () => {
        const payload = screensForPeerSync([sample]);
        expect(payload).toHaveLength(1);
        expect(payload[0].url).toBe(sample.url);
        expect(payload[0].gltfData).toBeUndefined();
        expect(applyPeerScreenList(payload)[0].id).toBe('screen-1');
        expect(applyPeerScreenList(null)).toEqual([]);
    });

    it('converts canister records and loads the right source per node type', async () => {
        const canister = screenToCanister(sample);
        expect(canister.screenId).toBe('screen-1');
        expect(screenFromCanister(canister).id).toBe('screen-1');

        const storage = memoryStorage();
        saveTreehouseScreens([sample], storage);
        expect(await loadScreensForNode({ nodeType: 0, storage })).toHaveLength(1);
        expect(await loadScreensForNode({ nodeType: 1, peerScreens: [sample] })).toHaveLength(1);

        const actor = { getAllScreens: vi.fn(async () => [canister]) };
        const nodeScreens = await loadScreensForNode({ nodeType: 2, getActor: async () => actor });
        expect(actor.getAllScreens).toHaveBeenCalledTimes(1);
        expect(nodeScreens[0].url).toBe(sample.url);
    });

    it('persists TreeHouse screens locally and user-node screens through setScreens', async () => {
        const storage = memoryStorage();
        const local = await persistScreensForNode([sample], { nodeType: 0, storage });
        expect(local.ok).toBe(true);
        expect(loadTreehouseScreens(storage)[0].title).toBe('Lobby feed');

        const actor = { setScreens: vi.fn(async () => ({ ok: null })) };
        const remote = await persistScreensForNode([sample], {
            nodeType: 2,
            getActor: async () => actor,
        });
        expect(remote.ok).toBe(true);
        expect(actor.setScreens).toHaveBeenCalledTimes(1);
        expect(serializeScreenList([sample])[0].aspect).toBe('16:9');
    });
});
