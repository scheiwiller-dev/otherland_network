import { describe, expect, it } from 'vitest';
import { localE2eGraceSeconds, localPeerOptions } from './localDevOverrides.js';

describe('local development overrides', () => {
    it('ignores PeerJS and grace query params off localhost', () => {
        expect(localPeerOptions({
            hostname: 'otherland.network',
            search: '?peerHost=127.0.0.1&peerPort=9000&peerPath=/myapp',
        })).toEqual({
            host: '0.peerjs.com',
            port: 443,
            secure: true,
            path: '/',
        });
        expect(localE2eGraceSeconds({
            hostname: 'otherland.network',
            search: '?e2eGraceSeconds=5',
        })).toBe(0);
    });

    it('reads local PeerJS and short grace overrides on localhost', () => {
        expect(localPeerOptions({
            hostname: '127.0.0.1',
            search: '?peerHost=127.0.0.1&peerPort=9000&peerPath=/myapp',
        })).toEqual({
            host: '127.0.0.1',
            port: 9000,
            secure: false,
            path: '/myapp',
        });
        expect(localE2eGraceSeconds({
            hostname: 'localhost',
            search: '?e2eGraceSeconds=5',
        })).toBe(5);
        expect(localE2eGraceSeconds({
            hostname: 'otherland_client.local.localhost',
            search: '?e2eGraceSeconds=5',
        })).toBe(5);
    });
});
