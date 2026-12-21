import { describe, expect, it } from 'vitest';
import { roleCanBuild, roleCanModerate, roleKey, roleLabel, roleVariant } from './nodeRoles.js';

describe('node roles', () => {
    it('normalizes Candid role variants', () => {
        expect(roleKey({ builder: null })).toBe('builder');
        expect(roleKey({ moderator: null })).toBe('moderator');
        expect(roleLabel('visitor')).toBe('Visitor');
        expect(roleVariant('moderator')).toEqual({ moderator: null });
    });

    it('maps builder and moderator rights', () => {
        expect(roleCanBuild('visitor')).toBe(false);
        expect(roleCanBuild('builder')).toBe(true);
        expect(roleCanModerate('builder')).toBe(false);
        expect(roleCanModerate('moderator')).toBe(true);
    });
});
