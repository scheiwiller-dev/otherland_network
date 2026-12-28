import { describe, expect, it } from 'vitest';
import { buildTreehouseEntries, treehouseEntryConnected } from './treehouseDirectory.js';
import { connectOwnTreehouse, connectRemoteTreehouse, idleConnection } from '../world/worldConnection.js';

describe('unified TreeHouse list', () => {
    it('always includes the owner TreeHouse first, then invite, then visited remotes', () => {
        const entries = buildTreehouseEntries({
            invitePeerId: 'invite-peer',
            visited: [
                { peerId: 'invite-peer', label: 'Already invited', lastVisitedAt: 3 },
                { peerId: 'visited-peer', label: 'Old visit', lastVisitedAt: 2 },
            ],
        });
        expect(entries.map((entry) => entry.kind)).toEqual(['own', 'invite', 'visited']);
        expect(entries[0].owned).toBe(true);
        expect(entries[1].peerId).toBe('invite-peer');
        expect(entries[2].canForget).toBe(true);
        expect(entries).toHaveLength(3);
    });

    it('lists open friend TreeHouses after an invite and before visited remotes', () => {
        const entries = buildTreehouseEntries({
            invitePeerId: 'invite-peer',
            friends: [
                { peerId: 'friend-peer', ownerUsername: 'Ada', ownerPrincipal: 'friend-1', open: true },
                { peerId: 'closed-peer', ownerUsername: 'Bea', open: false },
            ],
            visited: [{ peerId: 'visited-peer', label: 'Old visit', lastVisitedAt: 2 }],
        });
        expect(entries.map((entry) => entry.kind)).toEqual(['own', 'invite', 'friend', 'visited']);
        expect(entries[2].peerId).toBe('friend-peer');
        expect(entries[2].friend).toBe(true);
        expect(entries[2].label).toBe("Ada's TreeHouse");
    });

    it('marks the connected TreeHouse row', () => {
        const own = buildTreehouseEntries({})[0];
        expect(treehouseEntryConnected(own, idleConnection())).toBe(false);
        expect(treehouseEntryConnected(own, connectOwnTreehouse())).toBe(true);
        const remote = buildTreehouseEntries({
            visited: [{ peerId: 'peer-z', label: 'Zed' }],
        })[1];
        expect(treehouseEntryConnected(remote, connectRemoteTreehouse('peer-z'))).toBe(true);
        expect(treehouseEntryConnected(remote, connectOwnTreehouse())).toBe(false);
    });
});
