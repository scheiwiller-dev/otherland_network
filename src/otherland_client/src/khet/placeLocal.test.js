import { describe, expect, it, vi } from 'vitest';
import { saveTreehouseKhet } from './placeLocal.js';

describe('saveTreehouseKhet', () => {
    it('caches the mesh and stores metadata without the bytes', async () => {
        const gltfData = new Uint8Array([9, 9]);
        const khet = { khetId: 'k1', khetType: 'SceneObject', gltfData, position: [0, 0, 0] };
        const saveToCache = vi.fn(async () => {});
        const nodeSettings = { localKhets: {}, saveLocalKhets: vi.fn() };
        const khetController = { khets: {} };

        const metadata = await saveTreehouseKhet(khet, { saveToCache, nodeSettings, khetController });

        expect(saveToCache).toHaveBeenCalledWith('k1', khet);
        expect(metadata.gltfData).toBeUndefined();
        expect(nodeSettings.localKhets.k1).toBe(metadata);
        expect(nodeSettings.localKhets.k1.khetType).toBe('SceneObject');
        expect(nodeSettings.saveLocalKhets).toHaveBeenCalledTimes(1);
        expect(khetController.khets.k1).toBe(khet);
    });

    it('does not write custom texture bytes into localKhets metadata', async () => {
        const khet = {
            khetId: 'k2',
            khetType: 'SceneObject',
            gltfData: new Uint8Array([9, 9]),
            textures: [
                ['__otherland_material__.json', '{"preset":"custom"}'],
                ['albedo', new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])],
            ],
        };
        const saveToCache = vi.fn(async () => {});
        const nodeSettings = { localKhets: {}, saveLocalKhets: vi.fn() };
        const metadata = await saveTreehouseKhet(khet, { saveToCache, nodeSettings, khetController: { khets: {} } });
        expect(saveToCache.mock.calls[0][1].textures[1][1]).toBeInstanceOf(Uint8Array);
        expect(JSON.stringify(metadata).includes('1,2,3,4')).toBe(false);
    });
});
