import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('peerjs', () => ({ default: class FakePeer {} }));
vi.mock('../nodes/nodeManager.js', () => ({
    getUserNodeActor: vi.fn(async () => null),
}));
vi.mock('../khet/load.js', () => ({
    loadKhetMeshOnly: vi.fn(async () => null),
}));
vi.mock('../storage/idbCache.js', () => ({
    saveToCache: vi.fn(async () => {}),
    getFromCache: vi.fn(async () => null),
}));
vi.mock('../runtime/environment.js', () => ({
    applyEnvironmentSettings: vi.fn(),
}));
vi.mock('../ui/dialogs.js', () => ({
    showNoticeDialog: vi.fn(async () => {}),
}));

import { online } from './peermesh.js';
import { collectPresencePlayers, whosHereSummary } from '../avatars/nameTags.js';

const ALICE = 'aaaaa-aaaaa-alice';
const BOB = 'bbbbb-bbbbb-bob';

function resetPresence() {
    online.connectedPeers = new Map();
    online.remoteAvatars = new Map();
    online.remoteAvatarQueue = new Map();
    online.latestPositions = new Map();
    online.peerPrincipals = new Map();
    online.peerLabels = new Map();
    online.friendPrincipals = new Set();
    online.sessionPrincipals = null;
}

describe('peermesh session presence', () => {
    beforeEach(() => {
        resetPresence();
    });

    it('collapses duplicate peer ids for one principal before counting who is here', () => {
        online.latestPositions.set(ALICE, { position: { x: 1, y: 0, z: 0 } });
        online.latestPositions.set('peer-a1', { position: { x: 1, y: 0, z: 0 } });
        online.latestPositions.set('peer-a2', { position: { x: 1, y: 0, z: 0 } });
        online.connectedPeers.set('peer-a1', { close() {} });
        online.peerPrincipals.set('peer-a1', ALICE);
        online.peerPrincipals.set('peer-a2', ALICE);
        online.peerLabels.set('peer-a1', 'Alice');
        online.peerLabels.set('peer-a2', 'Alice');
        online.rememberPeerPrincipal('peer-a1', ALICE, 'Alice');

        const players = collectPresencePlayers(online);
        expect(players).toHaveLength(1);
        expect(whosHereSummary(players)).toBe('1 person here');
        expect(online.latestPositions.has(ALICE)).toBe(false);
    });

    it('prunes a departed remote user even when PeerJS never connected', () => {
        online.latestPositions.set('peer-alice', { position: { x: 0, y: 0, z: 0 } });
        online.latestPositions.set('peer-bob-1', { position: { x: 4, y: 0, z: 0 } });
        online.latestPositions.set('peer-bob-2', { position: { x: 4, y: 0, z: 0 } });
        online.peerPrincipals.set('peer-alice', ALICE);
        online.peerPrincipals.set('peer-bob-1', BOB);
        online.peerPrincipals.set('peer-bob-2', BOB);
        online.peerLabels.set('peer-alice', 'Alice');
        online.peerLabels.set('peer-bob-1', 'Bob');
        online.peerLabels.set('peer-bob-2', 'Bob');
        online.connectedPeers.set('peer-bob-1', {
            closed: false,
            close() { this.closed = true; },
        });

        online.reconcileSessionPlayers([ALICE]);

        expect(online.latestPositions.has('peer-bob-1')).toBe(false);
        expect(online.latestPositions.has('peer-bob-2')).toBe(false);
        expect(online.peerPrincipals.has('peer-bob-1')).toBe(false);
        expect(online.connectedPeers.has('peer-bob-1')).toBe(false);
        const players = collectPresencePlayers(online);
        expect(players.map((player) => player.id)).toEqual([ALICE]);
        expect(whosHereSummary(players)).toBe('1 person here');
    });
});
