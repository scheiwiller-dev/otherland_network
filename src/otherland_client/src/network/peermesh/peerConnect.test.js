import { describe, expect, it, vi } from 'vitest';
import { connectPeer } from './peerConnect.js';

describe('connectPeer', () => {
    it('returns null when the peer is missing, destroyed, or cannot dial', () => {
        expect(connectPeer(null, 'peer-a')).toBeNull();
        expect(connectPeer({ destroyed: true, connect: vi.fn() }, 'peer-a')).toBeNull();
        expect(connectPeer({ connect: vi.fn() }, '')).toBeNull();
    });

    it('returns the connection from a live peer', () => {
        const conn = { on: vi.fn() };
        const peer = { connect: vi.fn(() => conn) };
        expect(connectPeer(peer, 'peer-b')).toBe(conn);
        expect(peer.connect).toHaveBeenCalledWith('peer-b');
    });

    it('returns null when connect throws or yields nothing', () => {
        expect(connectPeer({ connect: () => undefined }, 'peer-c')).toBeNull();
        expect(connectPeer({ connect: () => { throw new Error('closed'); } }, 'peer-c')).toBeNull();
    });
});
