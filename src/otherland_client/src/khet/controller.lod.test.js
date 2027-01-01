import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../storage/idbCache.js', () => ({
    getFromCache: vi.fn(async () => null),
    saveToCache: vi.fn(async () => {}),
}));
vi.mock('../nodes/nodeManager.js', () => ({
    getUserNodeActor: vi.fn(async () => null),
}));

import { getFromCache } from '../storage/idbCache.js';
import { khetController } from './controller.js';
import { nodeSettings } from '../runtime/nodeState.js';

describe('khet LOD cache lookup', () => {
    beforeEach(() => {
        khetController.khets = {
            tower: { khetId: 'tower', khetType: 'SceneObject' },
        };
        nodeSettings.nodeType = 2;
        getFromCache.mockReset();
        getFromCache.mockResolvedValue(null);
    });

    it('does not treat a cached full GLB as lodGltfData', async () => {
        const full = new Uint8Array([1, 2, 3, 4]);
        getFromCache.mockImplementation(async (key) => {
            if (key === 'tower') return { gltfData: full };
            return null;
        });
        const ok = await khetController.fetchLodGltfDataForKhet('tower');
        expect(ok).toBe(false);
        expect(khetController.khets.tower.lodGltfData).toBeUndefined();
        expect(khetController.khets.tower.gltfData).toBeUndefined();
    });

    it('loads lodGltfData from the dedicated LOD cache entry', async () => {
        const lod = new Uint8Array([7, 7, 7]);
        getFromCache.mockImplementation(async (key) => {
            if (key === 'tower::lod') return { lodGltfData: lod };
            return null;
        });
        const ok = await khetController.fetchLodGltfDataForKhet('tower');
        expect(ok).toBe(true);
        expect(khetController.khets.tower.lodGltfData).toBe(lod);
    });
});
