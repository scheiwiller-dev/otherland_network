import { describe, expect, it } from 'vitest';
import {
    MAX_SHADOW_LIGHTS,
    normalizeWorldLight,
    serializeLightList,
    shadowLightIds,
} from './definition.js';

describe('world light metadata', () => {
    it('fills fixture defaults for point and spot lights', () => {
        const lamp = normalizeWorldLight({ lightId: 'lamp-1', fixture: 'warm-lamp' });
        expect(lamp.kind).toBe('point');
        expect(lamp.color).toBe('#ffc27a');
        const spot = normalizeWorldLight({ lightId: 'spot-1', fixture: 'spotlight' });
        expect(spot.kind).toBe('spot');
        expect(spot.angle).toBeGreaterThan(0);
    });

    it('caps serialized lights and shadow casters', () => {
        const lights = Array.from({ length: 20 }, (_, index) => ({
            lightId: `l${index}`,
            fixture: 'crystal-orb',
            castShadow: true,
            position: [index, 1, 0],
        }));
        expect(serializeLightList(lights)).toHaveLength(16);
        const shadows = shadowLightIds(lights, { x: 0, y: 1, z: 0 });
        expect(shadows.size).toBe(MAX_SHADOW_LIGHTS);
        expect(shadows.has('l0')).toBe(true);
    });
});
