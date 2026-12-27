import { describe, expect, it } from 'vitest';
import {
    DEFAULT_ATMOSPHERE,
    normalizeAtmosphere,
    normalizeSkyPreset,
    presetAtmosphere,
    sunDirection,
} from './atmosphere.js';

describe('atmosphere helpers', () => {
    it('maps legacy nebula to neon and defaults unknown presets', () => {
        expect(normalizeSkyPreset('nebula')).toBe('neon');
        expect(normalizeSkyPreset('storm')).toBe('day');
        expect(normalizeAtmosphere({}).skyPreset).toBe('day');
        expect(presetAtmosphere('starfield').zenith).not.toBe(DEFAULT_ATMOSPHERE.zenith);
    });

    it('keeps custom gradient colors and clamps sun elevation', () => {
        const env = normalizeAtmosphere({
            skyPreset: 'custom',
            zenith: '#112233',
            horizon: '445566',
            ground: '#778899',
            sunElevation: 120,
        });
        expect(env.zenith).toBe('#112233');
        expect(env.horizon).toBe('#445566');
        expect(env.sunElevation).toBe(89);
    });

    it('aims the sun from azimuth and elevation', () => {
        const noon = sunDirection(0, 90);
        expect(noon.y).toBeGreaterThan(0.99);
        const east = sunDirection(90, 0);
        expect(east.x).toBeGreaterThan(0.99);
    });
});
