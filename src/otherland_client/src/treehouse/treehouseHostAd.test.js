import { describe, expect, it } from 'vitest';
import { normalizeFriendTreehouse, treehouseHostAdvertisement } from './treehouseHostAd.js';

describe('TreeHouse host advertisement', () => {
    it('advertises an open host only while this client is on its own TreeHouse', () => {
        expect(treehouseHostAdvertisement({
            peerId: 'peer-1',
            hostingOpen: true,
            nodeType: 0,
        })).toEqual({ peerId: 'peer-1', open: true });
        expect(treehouseHostAdvertisement({
            peerId: 'peer-1',
            hostingOpen: true,
            nodeType: 1,
        }).open).toBe(false);
        expect(treehouseHostAdvertisement({
            peerId: '',
            hostingOpen: true,
            nodeType: 0,
        }).open).toBe(false);
    });

    it('normalizes canister friend TreeHouse rows', () => {
        expect(normalizeFriendTreehouse({
            friend: { toText: () => 'friend-1' },
            host: { peerId: 'peer-9', open: true },
        })).toEqual({ friend: 'friend-1', peerId: 'peer-9', open: true });
        expect(normalizeFriendTreehouse({ friend: 'friend-1', host: { peerId: '' } })).toBeNull();
    });
});
