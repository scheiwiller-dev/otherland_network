import { describe, expect, it } from 'vitest';
import {
    heightScale,
    nameTagOpacity,
    normalizeAppearance,
    validateAvatarBytes,
} from './appearance.js';

describe('avatar appearance', () => {
    it('keeps preset colors and falls back on an unknown preset', () => {
        const look = normalizeAppearance({ preset: 'orb', primary: '#112233', nametag: false });
        expect(look.preset).toBe('orb');
        expect(look.primary).toBe('#112233');
        expect(look.nametag).toBe(false);
        expect(normalizeAppearance({ preset: 'nope' }).preset).toBe('traveler');
    });

    it('normalizes height and validates GLB and VRM bytes', () => {
        expect(heightScale(3.4)).toBeCloseTo(0.5);
        const glb = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]);
        expect(validateAvatarBytes(glb, 'hero.glb').ok).toBe(true);
        expect(validateAvatarBytes(glb, 'hero.vrm').kind).toBe('vrm');
        expect(validateAvatarBytes(new Uint8Array([1, 2, 3]), 'hero.glb').ok).toBe(false);
    });

    it('fades nametags with distance', () => {
        expect(nameTagOpacity(0)).toBe(1);
        expect(nameTagOpacity(28)).toBe(0);
        expect(nameTagOpacity(14)).toBeGreaterThan(0.25);
    });
});
