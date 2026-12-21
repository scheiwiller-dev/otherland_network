import { describe, expect, it, vi } from 'vitest';
import { createHistory } from '../editor/history.js';
import { configFromPreset, parseMaterialFromTextures } from './materialConfig.js';
import {
    assignMaterialToKhet,
    mergeCachedKhetAssets,
    peerMaterialPayload,
    persistTreehouseMaterial,
} from './persistMaterial.js';

describe('material persistence helpers', () => {
    it('records material undo/redo snapshots on the editor history stack', () => {
        const history = createHistory();
        const before = { config: configFromPreset('wood'), albedo: null };
        const after = { config: configFromPreset('brick'), albedo: null };
        history.push({ type: 'material', khetId: 'wall-1', before, after });
        expect(history.undo()).toMatchObject({ type: 'material', khetId: 'wall-1' });
        expect(history.redo().after.config.preset).toBe('brick');
    });

    it('keeps TreeHouse localKhets lightweight while caching image blobs', async () => {
        const albedo = new Uint8Array([11, 22, 33, 44]);
        const khet = { khetId: 'frame-1', gltfData: new Uint8Array([1]), textures: [] };
        assignMaterialToKhet(khet, {
            preset: 'custom',
            customImage: { filename: 'art.webp', mime: 'image/webp' },
        }, albedo);
        const saveToCache = vi.fn(async () => {});
        const nodeSettings = { localKhets: {}, saveLocalKhets: vi.fn() };
        const metadata = await persistTreehouseMaterial(khet, { nodeSettings, saveToCache });
        expect(saveToCache).toHaveBeenCalledWith('frame-1', khet);
        expect(metadata.gltfData).toBeUndefined();
        expect(JSON.stringify(metadata).includes('11,22,33')).toBe(false);
        expect(parseMaterialFromTextures(khet.textures).albedo).toEqual(albedo);
        const merged = mergeCachedKhetAssets(metadata, khet);
        expect(parseMaterialFromTextures(merged.textures).albedo).toEqual(albedo);
    });

    it('builds a PeerJS payload with JSON only for procedural presets', () => {
        const khet = { khetId: 'wall-2', textures: [] };
        assignMaterialToKhet(khet, configFromPreset('concrete'));
        const payload = peerMaterialPayload(khet);
        expect(payload.khetId).toBe('wall-2');
        expect(payload.textures).toHaveLength(1);
        expect(typeof payload.textures[0][1]).toBe('string');
        expect(payload.textures[0][1]).toContain('concrete');
    });
});
