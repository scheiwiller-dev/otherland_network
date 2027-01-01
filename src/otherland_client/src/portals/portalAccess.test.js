import { describe, expect, it } from 'vitest';
import { canReadNodePortals } from './portalAccess.js';

describe('cross-node portal read access', () => {
    it('lets visitors read portals on a public node before joining', () => {
        expect(canReadNodePortals({ isPublic: true, canReadWorld: false })).toBe(true);
    });

    it('keeps private node portals hidden until the caller can read the world', () => {
        expect(canReadNodePortals({ isPublic: false, canReadWorld: false })).toBe(false);
        expect(canReadNodePortals({ isPublic: false, canReadWorld: true })).toBe(true);
    });

    it('hides portals from banned callers even on public nodes', () => {
        expect(canReadNodePortals({ isPublic: true, canReadWorld: true, banned: true })).toBe(false);
    });
});
