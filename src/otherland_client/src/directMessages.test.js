import { describe, expect, it } from 'vitest';
import {
    dmBelongsToThread,
    formatDmTargetLabel,
    isDirectMessage,
    resolveDmPeerId,
} from './directMessages.js';

describe('direct message helpers', () => {
    it('detects DM payloads and thread membership', () => {
        expect(isDirectMessage({ channel: 'dm', sender: 'a', to: 'b' })).toBe(true);
        expect(isDirectMessage({ text: 'hello' })).toBe(false);
        expect(dmBelongsToThread(
            { channel: 'dm', sender: 'friend', to: 'me' },
            { ownId: 'me', targetId: 'friend' },
        )).toBe(true);
        expect(formatDmTargetLabel('Ada', 'aaaaa')).toBe('DM · Ada');
    });

    it('resolves a friend principal to a connected PeerJS id', () => {
        const peerPrincipals = new Map([['peer-1', 'principal-a']]);
        const connectedPeers = new Map([['peer-1', {}]]);
        expect(resolveDmPeerId('principal-a', { peerPrincipals, connectedPeers })).toBe('peer-1');
        expect(resolveDmPeerId('peer-1', { peerPrincipals, connectedPeers })).toBe('peer-1');
        expect(resolveDmPeerId('missing', { peerPrincipals, connectedPeers })).toBe(null);
    });
});
