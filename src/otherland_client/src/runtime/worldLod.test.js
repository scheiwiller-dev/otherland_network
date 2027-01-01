import { describe, expect, it, vi } from 'vitest';
import {
    FULL_RES_RADIUS_M,
    LOAD_FULL,
    LOAD_LOD,
    LOAD_PROXY,
    WorldLodStreamer,
    distanceToKhet,
    isLargeWorld,
    lodAssetRef,
    partitionKhetsForLoad,
    wantsFullResolution,
    worldBoundingSpan,
} from './worldLod.js';

function khetAt(id, x, z, extra = {}) {
    return {
        khetId: id,
        khetType: 'SceneObject',
        position: [x, 0, z],
        originalSize: [1, 1, 1],
        scale: [1, 1, 1],
        ...extra,
    };
}

describe('large-world 100 m LOD plan', () => {
    it('keeps compact rooms on the small-world full-res path', () => {
        const room = [khetAt('floor', 0, 0), khetAt('wall', 4, 0), khetAt('lamp', 2, 3)];
        expect(worldBoundingSpan(room)).toBeLessThanOrEqual(FULL_RES_RADIUS_M);
        expect(isLargeWorld(room)).toBe(false);
        const plan = partitionKhetsForLoad(room, [0, 0, 0], { largeWorld: false });
        expect(plan.nearby).toHaveLength(3);
        expect(plan.distant).toHaveLength(0);
        expect(plan.nearby.every((item) => item.level === LOAD_FULL)).toBe(true);
    });

    it('detects a large world and splits nearby full-res from distant proxy/LOD', () => {
        const world = [
            khetAt('near', 10, 0),
            khetAt('far-proxy', 180, 0),
            khetAt('far-lod', 220, 0, { lodGltfDataRef: [['aaaaa-aa', 'lod-1', 32]] }),
        ];
        expect(isLargeWorld(world)).toBe(true);
        const plan = partitionKhetsForLoad(world, [0, 0, 0], { largeWorld: true });
        expect(plan.nearby.map((item) => item.khet.khetId)).toEqual(['near']);
        expect(plan.distant.map((item) => [item.khet.khetId, item.level])).toEqual([
            ['far-proxy', LOAD_PROXY],
            ['far-lod', LOAD_LOD],
        ]);
        expect(lodAssetRef(world[2])).toEqual({ kind: 'ref', ref: world[2].lodGltfDataRef });
        expect(distanceToKhet([0, 0, 0], world[1])).toBeGreaterThan(FULL_RES_RADIUS_M);
    });

    it('uses hysteresis so a full-res khet does not demote at the 100 m boundary', () => {
        expect(wantsFullResolution(100)).toBe(true);
        expect(wantsFullResolution(101)).toBe(false);
        expect(wantsFullResolution(104, { currentlyFull: true })).toBe(true);
        expect(wantsFullResolution(120, { currentlyFull: true })).toBe(false);
    });
});

describe('WorldLodStreamer', () => {
    function harness() {
        const loaded = [];
        const distant = [];
        const unloaded = [];
        const streamer = new WorldLodStreamer({
            loadFull: vi.fn(async (khetId) => {
                loaded.push(khetId);
                return { mesh: { khetId } };
            }),
            showDistant: vi.fn(async (khetId, meta) => {
                distant.push([khetId, meta.level]);
                return { mesh: { khetId } };
            }),
            unload: vi.fn(async (khetId) => { unloaded.push(khetId); }),
        });
        return { streamer, loaded, distant, unloaded };
    }

    it('loads every small-world khet at full resolution', async () => {
        const { streamer, loaded, distant } = harness();
        const khets = {
            a: khetAt('a', 0, 0),
            b: khetAt('b', 6, 2),
        };
        const snap = await streamer.begin({ khets, playerPosition: [0, 0, 0], generation: 1 });
        expect(snap.largeWorld).toBe(false);
        expect(loaded).toEqual(['a', 'b']);
        expect(distant).toEqual([]);
    });

    it('loads nearby khets full-res and distant khets as LOD or proxy', async () => {
        const { streamer, loaded, distant } = harness();
        const khets = {
            near: khetAt('near', 8, 0),
            proxy: khetAt('proxy', 160, 0),
            lod: khetAt('lod', 190, 0, { lodHash: 'lod-hash' }),
        };
        const snap = await streamer.begin({ khets, playerPosition: [0, 0, 0], generation: 1 });
        expect(snap.largeWorld).toBe(true);
        expect(loaded).toEqual(['near']);
        expect(distant).toEqual([['proxy', LOAD_PROXY], ['lod', LOAD_LOD]]);
    });

    it('promotes a distant khet after the player walks within 100 m', async () => {
        const { streamer, loaded, unloaded } = harness();
        const khets = {
            near: khetAt('near', 0, 0),
            far: khetAt('far', 180, 0),
            edge: khetAt('edge', 0, 250),
        };
        await streamer.begin({ khets, playerPosition: [0, 0, 0], generation: 1 });
        expect(loaded).toEqual(['near']);
        await streamer.update([180, 0, 0], { generation: 1 });
        expect(loaded).toContain('far');
        expect(streamer.entries.get('far').level).toBe(LOAD_FULL);
        expect(streamer.entries.get('edge').level).toBe(LOAD_PROXY);
    });

    it('keeps the distant proxy retryable when promotion fails', async () => {
        const { streamer, unloaded } = harness();
        streamer.loadFull = vi.fn(async (khetId) => {
            if (khetId === 'far') return { mesh: null };
            return { mesh: { khetId } };
        });
        const khets = {
            near: khetAt('near', 0, 0),
            far: khetAt('far', 180, 0),
            span: khetAt('span', 0, 220),
        };
        await streamer.begin({ khets, playerPosition: [0, 0, 0], generation: 1 });
        await streamer.update([180, 0, 0], { generation: 1 });
        expect(unloaded).not.toContain('far');
        expect(streamer.entries.get('far').level).toBe(LOAD_PROXY);
        streamer.loadFull = vi.fn(async (khetId) => ({ mesh: { khetId } }));
        await streamer.update([180, 0, 0], { generation: 1 });
        expect(streamer.entries.get('far').level).toBe(LOAD_FULL);
    });

    it('demotes a full-resolution khet after the player walks beyond radius plus hysteresis', async () => {
        const { streamer, distant, unloaded } = harness();
        const khets = {
            near: khetAt('near', 0, 0),
            far: khetAt('far', 180, 0),
            span: khetAt('span', 0, 220),
        };
        await streamer.begin({ khets, playerPosition: [0, 0, 0], generation: 1 });
        await streamer.update([180, 0, 0], { generation: 1 });
        expect(streamer.entries.get('far').level).toBe(LOAD_FULL);
        await streamer.update([180, 0, 104], { generation: 1 });
        expect(streamer.entries.get('far').level).toBe(LOAD_FULL);
        distant.length = 0;
        await streamer.update([0, 0, 0], { generation: 1 });
        expect(unloaded).toContain('far');
        expect(distant).toContainEqual(['far', LOAD_PROXY]);
        expect(streamer.entries.get('far').level).toBe(LOAD_PROXY);
        expect(streamer.entries.get('near').level).toBe(LOAD_FULL);
    });

    it('advances generation on begin so an earlier promotion cannot replace a resync', async () => {
        let release;
        const gate = new Promise((resolve) => { release = resolve; });
        const streamer = new WorldLodStreamer({
            loadFull: vi.fn(async (khetId) => {
                if (khetId === 'far') await gate;
                return { mesh: { khetId } };
            }),
            showDistant: vi.fn(async (khetId) => ({ mesh: { khetId } })),
            unload: vi.fn(async () => {}),
        });
        const khets = {
            near: khetAt('near', 0, 0),
            far: khetAt('far', 180, 0),
            span: khetAt('span', 0, 220),
        };
        await streamer.begin({ khets, playerPosition: [0, 0, 0], generation: 1 });
        const pending = streamer.update([180, 0, 0], { generation: 1 });
        await Promise.resolve();
        const snap = await streamer.begin({ khets, playerPosition: [0, 0, 0], generation: 1 });
        expect(snap.generation).toBeGreaterThan(1);
        release();
        await pending;
        expect(streamer.entries.get('far').level).toBe(LOAD_PROXY);
        expect(streamer.generation).toBe(snap.generation);
    });

    it('aborts in-flight work when the node generation changes', async () => {
        let release;
        const gate = new Promise((resolve) => { release = resolve; });
        const loaded = [];
        const streamer = new WorldLodStreamer({
            loadFull: vi.fn(async (khetId) => {
                loaded.push(khetId);
                if (khetId === 'near') await gate;
            }),
            showDistant: vi.fn(async () => {}),
            unload: vi.fn(async () => {}),
        });
        const khets = {
            near: khetAt('near', 0, 0),
            far: khetAt('far', 180, 0),
            span: khetAt('span', 0, 220),
        };
        const pending = streamer.begin({ khets, playerPosition: [0, 0, 0], generation: 1 });
        await Promise.resolve();
        streamer.abort();
        release();
        const snap = await pending;
        expect(snap.aborted).toBe(true);
        expect(loaded).toEqual(['near']);
        expect(streamer.showDistant).not.toHaveBeenCalled();
    });
});
