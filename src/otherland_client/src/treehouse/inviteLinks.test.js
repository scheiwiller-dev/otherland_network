import { describe, expect, it } from 'vitest';
import {
    formatInviteExpiry,
    invitationRecord,
    invitationToken,
    friendInviteUrl,
    inviteCopyText,
    invitePath,
    isLegacyInviteToken,
} from './inviteLinks.js';

describe('invite link helpers', () => {
    it('formats Motoko nanosecond expiry as a local date', () => {
        const expiration = 1_800_000_000_000_000_000n;
        expect(formatInviteExpiry(expiration)).toMatch(/^Expires /);
        expect(formatInviteExpiry(0)).toBe('Expiry unknown');
    });

    it('builds invite paths and recognizes legacy counter-timestamp tokens', () => {
        expect(invitePath('abc123')).toBe('/?invite=abc123');
        expect(isLegacyInviteToken('12-1730000000000000000')).toBe(true);
        expect(isLegacyInviteToken('a1b2c3d4')).toBe(false);
    });

    it('reads tuple invitation entries from Administrator', () => {
        const entry = ['tok', { inviter: 'aaaaa-aa', expiration: 9 }];
        expect(invitationToken(entry)).toBe('tok');
        expect(invitationRecord(entry).expiration).toBe(9);
    });

    it('copies only the clean invite URL and strips expiry text', () => {
        const url = 'https://otherland.example/?invite=abc123';
        expect(inviteCopyText(`${url} · Expires 12/27/2026, 3:00:00 PM`)).toBe(url);
        expect(inviteCopyText(`${url} · Expiry unknown`)).toBe(url);
        expect(friendInviteUrl('https://otherland.example/', 'abc123')).toBe(url);
    });
});
