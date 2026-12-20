import { describe, expect, it } from 'vitest';
import {
    accessModeKey,
    accessModeLabel,
    accessModeVariant,
    looksLikePrincipalOrCanister,
} from './nodeAccess.js';

describe('node access mode helpers', () => {
    it('reads Candid variants, including optional query wrappers', () => {
        expect(accessModeKey({ public: null })).toBe('public');
        expect(accessModeKey([{ friends: null }])).toBe('friends');
        expect(accessModeKey({ allowlist: null })).toBe('allowlist');
        expect(accessModeKey(null)).toBe('allowlist');
    });

    it('builds variants and labels for Node Settings', () => {
        expect(accessModeVariant('public')).toEqual({ public: null });
        expect(accessModeVariant('friends')).toEqual({ friends: null });
        expect(accessModeLabel('friends')).toBe('Friends only');
        expect(looksLikePrincipalOrCanister('aaaaa-aa')).toBe(true);
        expect(looksLikePrincipalOrCanister('Ada')).toBe(false);
    });
});
