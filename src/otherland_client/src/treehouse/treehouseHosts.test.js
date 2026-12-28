import { describe, expect, it } from 'vitest';
import { applyTreehouseFriendMeta, treehouseHostLabel, treehouseIsFriend } from './treehouseHosts.js';

describe('TreeHouse host labels', () => {
    it('prefers a friend username over a raw peer id', () => {
        const entry = {
            kind: 'visited',
            peerId: 'peer-aaa',
            host: 'peer-aaa',
            ownerPrincipal: 'friend-1',
            ownerUsername: '',
        };
        const names = new Map([['friend-1', 'ada']]);
        expect(treehouseHostLabel(entry, { friendUsernames: names })).toBe('ada');
        expect(treehouseIsFriend(entry, new Set(['friend-1']))).toBe(true);
    });

    it('marks friend-owned visited rows', () => {
        const [row] = applyTreehouseFriendMeta([{
            kind: 'visited',
            peerId: 'peer-aaa',
            host: 'peer-aaa',
            ownerPrincipal: 'friend-1',
            ownerUsername: 'ada',
        }], {
            friendPrincipals: new Set(['friend-1']),
            friendUsernames: new Map([['friend-1', 'ada']]),
        });
        expect(row.host).toBe('ada');
        expect(row.friend).toBe(true);
    });
});
