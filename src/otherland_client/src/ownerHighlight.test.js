import { describe, expect, it } from 'vitest';
import {
    isOwnedNode,
    isOwnedTreehouse,
    ownerBadgeHtml,
    ownerRowClass,
} from './ownerHighlight.js';

describe('owner highlighting', () => {
    it('marks nodes owned by the current principal or owned-id list', () => {
        expect(isOwnedNode(
            { canisterId: 'aaaaa-aa', owner: 'me' },
            { userPrincipal: 'me', ownedIds: [] },
        )).toBe(true);
        expect(isOwnedNode(
            { canisterId: 'bbbbb-bb', owner: 'other' },
            { userPrincipal: 'me', ownedIds: ['bbbbb-bb'] },
        )).toBe(true);
        expect(isOwnedNode(
            { canisterId: 'ccccc-cc', owner: 'other' },
            { userPrincipal: 'me', ownedIds: [] },
        )).toBe(false);
    });

    it('always treats the user TreeHouse as owned', () => {
        expect(isOwnedTreehouse({ kind: 'own' })).toBe(true);
        expect(isOwnedTreehouse({ kind: 'visited', owned: false })).toBe(false);
        expect(ownerRowClass(true)).toBe('is-owner-row');
        expect(ownerBadgeHtml(true)).toContain('Owner');
        expect(ownerBadgeHtml(false)).toBe('');
    });
});
