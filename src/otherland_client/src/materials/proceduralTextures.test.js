import { describe, expect, it } from 'vitest';
import {
    PROCEDURAL_PRESET_IDS,
    PROCEDURAL_TEXTURE_SIZE,
    clearProceduralTextureCache,
    generateProceduralPixels,
    getProceduralMaps,
    getProceduralPreset,
    isProceduralPreset,
    listProceduralPresets,
    proceduralCacheSize,
    tileableNoise,
} from './proceduralTextures.js';
import { computeUvRepeat, normalizeUv, worldTileSize } from './uvMapping.js';

describe('procedural texture presets', () => {
    it('registers the twelve requested PBR presets with defaults', () => {
        expect(PROCEDURAL_PRESET_IDS).toEqual([
            'wood',
            'concrete',
            'brick',
            'stone-tile',
            'marble',
            'grass',
            'sand',
            'brushed-metal',
            'dark-slate',
            'carpet',
            'glass',
            'neon',
        ]);
        expect(listProceduralPresets()).toHaveLength(12);
        expect(getProceduralPreset('glass').opacity).toBeLessThan(1);
        expect(getProceduralPreset('neon').emissiveIntensity).toBeGreaterThan(1);
        expect(getProceduralPreset('brushed-metal').metalness).toBeGreaterThan(0.5);
        expect(isProceduralPreset('brick')).toBe(true);
        expect(isProceduralPreset('original')).toBe(false);
    });

    it('generates wrap-friendly maps and reuses the in-memory cache', () => {
        clearProceduralTextureCache();
        const pixels = generateProceduralPixels('wood', 32);
        expect(pixels.albedo).toHaveLength(32 * 32 * 4);
        expect(pixels.bump).toHaveLength(32 * 32 * 4);
        const left = pixels.albedo[0];
        const right = pixels.albedo[(31) * 4];
        expect(Math.abs(left - right)).toBeLessThan(80);

        const first = getProceduralMaps('brick', PROCEDURAL_TEXTURE_SIZE);
        const second = getProceduralMaps('brick', PROCEDURAL_TEXTURE_SIZE);
        expect(second).toBe(first);
        expect(proceduralCacheSize()).toBe(1);
        expect(tileableNoise(0, 0, 16, 3)).toBeCloseTo(tileableNoise(16, 0, 16, 3));
        clearProceduralTextureCache();
    });
});

describe('UV auto-tiling math', () => {
    it('keeps manual repeat when auto-tile is off', () => {
        expect(computeUvRepeat({
            uv: { repeatX: 2, repeatY: 3, autoTile: false },
            originalSize: [4, 3, 0.2],
            scale: [3, 1, 1],
        })).toEqual({ repeatX: 2, repeatY: 3 });
    });

    it('adds tiles when a 4m wall is stretched to 12m', () => {
        const world = worldTileSize([4, 3, 0.2], [3, 1, 1]);
        expect(world.x).toBeCloseTo(3);
        expect(world.y).toBeCloseTo(1);
        expect(computeUvRepeat({
            uv: { repeatX: 1, repeatY: 1, autoTile: true },
            originalSize: [4, 3, 0.2],
            scale: [3, 1, 1],
        })).toEqual({ repeatX: 3, repeatY: 1 });
        expect(computeUvRepeat({
            uv: { repeatX: 1, repeatY: 1, autoTile: true },
            originalSize: [4, 3, 0.2],
            scale: [1, 1, 1],
        })).toEqual({ repeatX: 1, repeatY: 1 });
    });

    it('fits a custom image once across world-scale UVs', () => {
        expect(computeUvRepeat({
            uv: { repeatX: 1, repeatY: 1, autoTile: false },
            uvSpan: { u: 4, v: 3, minU: -2, minV: 0 },
            fitOnce: true,
        })).toEqual({ repeatX: 0.25, repeatY: 1 / 3 });
    });

    it('normalizes UV defaults', () => {
        expect(normalizeUv({}).repeatX).toBe(1);
        expect(normalizeUv({ autoTile: 1 }).autoTile).toBe(true);
    });
});
