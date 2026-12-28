import { describe, expect, it } from 'vitest';
import { collectPresencePlayers, nearbyNameTags, whosHereSummary } from './nameTags.js';

describe('name tags and who is here', () => {
    it('keeps nearby players and drops distant ones', () => {
        const nearby = nearbyNameTags([
            { id: 'near', position: { x: 2, y: 0, z: 2 } },
            { id: 'far', position: { x: 80, y: 0, z: 0 } },
        ], { x: 0, y: 0, z: 0 }, 10);
        expect(nearby.map((player) => player.id)).toEqual(['near']);
    });

    it('summarizes who is here', () => {
        expect(whosHereSummary([])).toBe('Nobody else is here');
        expect(whosHereSummary([{ id: 'a' }])).toBe('1 person here');
        expect(whosHereSummary([{ id: 'a' }, { id: 'b' }])).toBe('2 people here');
    });

    it('deduplicates PeerJS retries and principal-keyed entries for the same user', () => {
        const alice = 'aaaaa-aaaaa-alice';
        const players = collectPresencePlayers({
            latestPositions: new Map([
                [alice, { position: { x: 1, y: 0, z: 1 } }],
                ['peer-alice-1', { position: { x: 1, y: 0, z: 1 } }],
                ['peer-alice-2', { position: { x: 2, y: 0, z: 2 } }],
            ]),
            connectedPeers: new Map([
                ['peer-alice-1', {}],
                ['peer-alice-2', {}],
            ]),
            remoteAvatars: new Map(),
            peerPrincipals: new Map([
                ['peer-alice-1', alice],
                ['peer-alice-2', alice],
            ]),
            peerLabels: new Map([
                [alice, 'Alice'],
                ['peer-alice-1', 'Alice'],
                ['peer-alice-2', 'Alice'],
            ]),
            friendPrincipals: new Set(),
        });
        expect(players).toHaveLength(1);
        expect(players[0].id).toBe(alice);
        expect(players[0].label).toBe('Alice');
        expect(whosHereSummary(players)).toBe('1 person here');
    });

    it('drops a remote user who is no longer in the node session list', () => {
        const alice = 'aaaaa-aaaaa-alice';
        const bob = 'bbbbb-bbbbb-bob';
        const online = {
            latestPositions: new Map([
                ['peer-alice', { position: { x: 1, y: 0, z: 0 } }],
                ['peer-bob-1', { position: { x: 3, y: 0, z: 0 } }],
                ['peer-bob-2', { position: { x: 3, y: 0, z: 0 } }],
            ]),
            connectedPeers: new Map([
                ['peer-alice', {}],
                ['peer-bob-1', {}],
            ]),
            remoteAvatars: new Map(),
            peerPrincipals: new Map([
                ['peer-alice', alice],
                ['peer-bob-1', bob],
                ['peer-bob-2', bob],
            ]),
            peerLabels: new Map([
                ['peer-alice', 'Alice'],
                ['peer-bob-1', 'Bob'],
                ['peer-bob-2', 'Bob'],
            ]),
            friendPrincipals: new Set(),
            sessionPrincipals: new Set([alice]),
        };
        const players = collectPresencePlayers(online);
        expect(players.map((player) => player.label)).toEqual(['Alice']);
        expect(whosHereSummary(players)).toBe('1 person here');
    });
});
