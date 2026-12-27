import { describe, expect, it } from 'vitest';
import {
    CUSTOM_PRESET,
    MATERIAL_ALBEDO_NAME,
    MATERIAL_JSON_NAME,
    ORIGINAL_PRESET,
    configFromPreset,
    defaultMaterialConfig,
    lightweightTextures,
    normalizeMaterialConfig,
    normalizeTexturesForCanister,
    parseMaterialFromTextures,
    restoreTexturesFromCache,
    restoreTexturesFromPeer,
    serializeMaterialToTextures,
    serializeTexturesForPeer,
    treehouseMetadataFromKhet,
} from './materialConfig.js';
import { khetMetadataForCanister } from '../khet/pose.js';

describe('material config serialization', () => {
    it('stores a procedural preset as a tiny JSON descriptor with no image bytes', () => {
        const config = configFromPreset('brick');
        const textures = serializeMaterialToTextures(config);
        expect(textures).toHaveLength(1);
        expect(textures[0][0]).toBe(MATERIAL_JSON_NAME);
        const parsed = parseMaterialFromTextures(textures);
        expect(parsed.config.preset).toBe('brick');
        expect(parsed.albedo).toBeNull();
        expect(parsed.legacy).toEqual([]);
        const json = JSON.parse(new TextDecoder().decode(textures[0][1]));
        expect(json.preset).toBe('brick');
        expect(JSON.stringify(json).length).toBeLessThan(500);
    });

    it('round-trips a custom image blob beside the JSON descriptor', () => {
        const albedo = new Uint8Array([1, 2, 3, 4, 5]);
        const config = normalizeMaterialConfig({
            preset: CUSTOM_PRESET,
            customImage: { filename: 'art.webp', mime: 'image/webp' },
            tint: '#ffccaa',
        });
        const textures = serializeMaterialToTextures(config, albedo);
        expect(textures.map(([name]) => name)).toEqual([MATERIAL_JSON_NAME, MATERIAL_ALBEDO_NAME]);
        const parsed = parseMaterialFromTextures(textures);
        expect(parsed.config.customImage.filename).toBe('art.webp');
        expect(Array.from(parsed.albedo)).toEqual([1, 2, 3, 4, 5]);
    });

    it('keeps legacy raw texture entries backwards compatible', () => {
        const legacyBlob = new Uint8Array([9, 8, 7]);
        const parsed = parseMaterialFromTextures([['diffuse', legacyBlob]]);
        expect(parsed.config).toBeNull();
        expect(parsed.legacy).toEqual([['diffuse', legacyBlob]]);
        const mixed = serializeMaterialToTextures(configFromPreset('wood'), null, [['diffuse', legacyBlob]]);
        expect(mixed.some(([name]) => name === 'diffuse')).toBe(true);
        expect(parseMaterialFromTextures(mixed).config.preset).toBe('wood');
    });

    it('strips heavy blobs from TreeHouse localStorage metadata', () => {
        const albedo = new Uint8Array(2048).fill(7);
        const khet = {
            khetId: 'k1',
            gltfData: new Uint8Array([1, 2, 3]),
            textures: serializeMaterialToTextures(
                normalizeMaterialConfig({
                    preset: CUSTOM_PRESET,
                    customImage: { filename: 'photo.jpg', mime: 'image/jpeg' },
                }),
                albedo,
            ),
        };
        const metadata = treehouseMetadataFromKhet(khet);
        expect(metadata.gltfData).toBeUndefined();
        const stored = JSON.stringify(metadata);
        expect(stored.includes('7,7,7,7')).toBe(false);
        expect(lightweightTextures(khet.textures).find(([name]) => name === MATERIAL_ALBEDO_NAME)[1]).toBeNull();
        const restored = restoreTexturesFromCache(metadata.textures, khet.textures);
        expect(parseMaterialFromTextures(restored).albedo.byteLength).toBe(2048);
    });

    it('encodes canister blobs and peer payloads', () => {
        const textures = serializeMaterialToTextures(configFromPreset('neon'));
        const canister = normalizeTexturesForCanister(textures);
        expect(canister[0][1]).toBeInstanceOf(Uint8Array);
        const metadata = khetMetadataForCanister({
            khetId: 'k1',
            khetType: 'SceneObject',
            position: [0, 0, 0],
            scale: [1, 1, 1],
            textures,
        });
        expect(metadata.textures[0][0][0]).toBe(MATERIAL_JSON_NAME);

        const albedo = new Uint8Array([4, 5, 6]);
        const peer = serializeTexturesForPeer(serializeMaterialToTextures(
            normalizeMaterialConfig({
                preset: CUSTOM_PRESET,
                customImage: { filename: 'a.webp', mime: 'image/webp' },
            }),
            albedo,
        ));
        expect(typeof peer[0][1]).toBe('string');
        expect(peer[1][1]).toEqual([4, 5, 6]);
        const restored = restoreTexturesFromPeer(peer);
        expect(parseMaterialFromTextures(restored).albedo).toEqual(albedo);
    });

    it('resets to original by omitting the material descriptor', () => {
        const textures = serializeMaterialToTextures(defaultMaterialConfig());
        expect(textures).toEqual([]);
        expect(parseMaterialFromTextures(textures).config).toBeNull();
        expect(ORIGINAL_PRESET).toBe('original');
    });
});
