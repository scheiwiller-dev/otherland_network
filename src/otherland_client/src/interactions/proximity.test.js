import { describe, expect, it } from 'vitest';
import {
    glowBand,
    glowOpacity,
    nextProximityCrossing,
} from './proximity.js';

describe('interaction proximity glow and triggers', () => {
    it('hides far glow, fades on approach, and brightens in range', () => {
        expect(glowBand(4, 2)).toBe('hidden');
        expect(glowOpacity(4, 2)).toBe(0);
        expect(glowBand(2.5, 2)).toBe('approach');
        const mid = glowOpacity(2.5, 2);
        expect(mid).toBeGreaterThan(0.12);
        expect(mid).toBeLessThan(0.5);
        expect(glowBand(1.2, 2)).toBe('in_range');
        expect(glowOpacity(1.2, 2, { active: false })).toBe(0.55);
        expect(glowOpacity(1.2, 2, { active: true })).toBe(0.82);
    });

    it('fires proximity enter and exit only on threshold crossing', () => {
        expect(nextProximityCrossing(false, 3, 2)).toEqual({ inside: false, event: null });
        expect(nextProximityCrossing(false, 1.5, 2)).toEqual({ inside: true, event: 'proximity_enter' });
        expect(nextProximityCrossing(true, 1.4, 2)).toEqual({ inside: true, event: null });
        expect(nextProximityCrossing(true, 2.4, 2)).toEqual({ inside: false, event: 'proximity_exit' });
        expect(nextProximityCrossing(false, 2.4, 2)).toEqual({ inside: false, event: null });
    });
});
