import { describe, expect, it } from 'vitest';
import { preApprovedFunctions, triggerInteraction } from './interaction.js';

describe('legacy interaction actions', () => {
    it('no longer exposes red edit, pickup, or place actions', () => {
        expect(preApprovedFunctions.editProperty).toBeUndefined();
        expect(preApprovedFunctions.pickupObject).toBeUndefined();
        expect(preApprovedFunctions.placeObject).toBeUndefined();
        expect(typeof triggerInteraction).toBe('function');
    });
});
