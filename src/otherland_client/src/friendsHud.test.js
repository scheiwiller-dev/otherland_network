import { describe, expect, it } from 'vitest';
import {
    actionFailureMessage,
    inviteAcceptMessage,
    sortFriendsHudEntries,
} from './friendsHud.js';

describe('friends HUD and invite copy', () => {
    it('sorts the in-world Friends HUD online-first', () => {
        const sorted = sortFriendsHudEntries([
            { label: 'Cara', status: 'offline' },
            { label: 'Ada', status: 'online' },
            { label: 'Bea', status: 'away' },
            { label: 'Dan', status: 'online' },
        ]);
        expect(sorted.map((entry) => entry.label)).toEqual(['Ada', 'Dan', 'Bea', 'Cara']);
    });

    it('names the inviter in the acceptance dialog when a username is available', () => {
        expect(inviteAcceptMessage('Ada')).toBe('Accept friend request from Ada?');
        expect(inviteAcceptMessage('')).toBe('Accept friend request?');
    });

    it('surfaces revoke and add-friend failures instead of swallowing them', () => {
        expect(actionFailureMessage({ err: 'Could not revoke node access' })).toBe('Could not revoke node access');
        expect(actionFailureMessage(new Error('blob_of_principal: principal too short'))).toMatch(/principal too short/);
        expect(actionFailureMessage(null, 'Could not send friend request')).toBe('Could not send friend request');
    });
});
