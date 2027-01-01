import { describe, expect, it } from 'vitest';
import {
    remoteJoinFailureMessage,
    remoteWorldReady,
    waitForRemoteTreehouseWorld,
} from './treehouseJoin.js';

describe('remote TreeHouse join readiness', () => {
    it('is ready only after init, khetlist, and gltf downloads finish', () => {
        expect(remoteWorldReady({ nodeConfig: null, khetsAreLoaded: false })).toBe(false);
        expect(remoteWorldReady({
            nodeConfig: { owner: 'host' },
            khetsAreLoaded: true,
            khetGltfDataLoaded: new Map([['room-1', false]]),
        })).toBe(false);
        expect(remoteWorldReady({
            nodeConfig: { owner: 'host' },
            khetsAreLoaded: true,
            khetGltfDataLoaded: new Map([['room-1', true]]),
        })).toBe(true);
        expect(remoteWorldReady({
            nodeConfig: { owner: 'host' },
            khetsAreLoaded: true,
            khetGltfDataLoaded: new Map(),
        })).toBe(true);
    });

    it('waits until the host world is ready', async () => {
        const online = {
            nodeConfig: null,
            khetsAreLoaded: false,
            khetGltfDataLoaded: new Map(),
            connectedPeers: new Map([['host', {}]]),
        };
        let ticks = 0;
        const result = await waitForRemoteTreehouseWorld(online, {
            timeoutMs: 500,
            sleep: async () => {
                ticks += 1;
                if (ticks === 2) {
                    online.nodeConfig = { owner: 'host' };
                    online.khetsAreLoaded = true;
                }
            },
        });
        expect(result.ok).toBe(true);
    });

    it('surfaces a closed or unreachable host', async () => {
        expect(remoteJoinFailureMessage({ joinRejectedReason: 'This TreeHouse is closed.' }))
            .toBe('This TreeHouse is closed.');
        const result = await waitForRemoteTreehouseWorld({
            joinRejectedReason: 'This TreeHouse is closed.',
            connectedPeers: new Map(),
        }, { timeoutMs: 10, sleep: async () => {} });
        expect(result).toEqual({ ok: false, message: 'This TreeHouse is closed.' });
    });
});
