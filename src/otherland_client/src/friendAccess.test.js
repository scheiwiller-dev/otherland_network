import { describe, expect, it } from 'vitest';
import { accessDiff, nodeAccessState } from './friendAccess.js';

describe('friend node access', () => {
    it('pre-checks nodes the friend can already visit', () => {
        const invited = nodeAccessState(
            { canisterId: 'aaaaa-aa', title: 'Dock', isPublic: false },
            'friend-1',
            ['friend-1'],
        );
        expect(invited.hasAccess).toBe(true);
        expect(invited.label).toBe('Current access');

        const open = nodeAccessState(
            { canisterId: 'bbbbb-bb', title: 'Plaza', isPublic: true },
            'friend-1',
            [],
        );
        expect(open.hasAccess).toBe(true);
        expect(open.label).toBe('Public');
    });

    it('diffs grants and revokes for one save action', () => {
        expect(accessDiff(['aaaaa-aa'], ['aaaaa-aa', 'bbbbb-bb'])).toEqual({
            grant: ['bbbbb-bb'],
            revoke: [],
        });
        expect(accessDiff(['aaaaa-aa', 'bbbbb-bb'], ['bbbbb-bb'])).toEqual({
            grant: [],
            revoke: ['aaaaa-aa'],
        });
    });
});
