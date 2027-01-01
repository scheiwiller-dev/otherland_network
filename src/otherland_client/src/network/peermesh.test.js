import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { peers, FakePeer, createConn } = vi.hoisted(() => {
    const peers = [];

    function createConn(peerId) {
        const handlers = {};
        return {
            peer: peerId,
            open: false,
            sent: [],
            on(event, fn) {
                (handlers[event] ||= []).push(fn);
            },
            emit(event, ...args) {
                if (event === 'open') this.open = true;
                for (const fn of [...(handlers[event] || [])]) fn(...args);
            },
            send(data) {
                this.sent.push(data);
            },
            close() {
                this.open = false;
                this.emit('close');
            },
        };
    }

    class FakePeer {
        constructor() {
            this.handlers = {};
            this.destroyed = false;
            this.outgoing = [];
            peers.push(this);
        }

        on(event, fn) {
            (this.handlers[event] ||= []).push(fn);
        }

        emit(event, ...args) {
            for (const fn of [...(this.handlers[event] || [])]) fn(...args);
        }

        connect(peerId) {
            const conn = createConn(peerId);
            this.outgoing.push(conn);
            return conn;
        }

        destroy() {
            this.destroyed = true;
        }
    }

    return { peers, FakePeer, createConn };
});

vi.mock('peerjs', () => ({ default: FakePeer }));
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
import { nodeSettings } from '../runtime/nodeState.js';
import { currentTopBarStatus, resetTopBarStatus } from '../ui/topBarStatus.js';

const HOST_ID = 'host-peer';
const GUEST_ID = 'guest-peer';

function installDom() {
    const elements = {
        'enter-treehouse-btn': { disabled: false },
        'peerid-display': { textContent: '' },
    };
    globalThis.document = {
        getElementById: (id) => elements[id] || null,
    };
    return elements;
}

function resetOnline() {
    if (online.peerOpenTimer) {
        clearTimeout(online.peerOpenTimer);
        online.peerOpenTimer = null;
    }
    online.connected = false;
    online.quickConnect = false;
    online.isHosting = false;
    online.isJoined = false;
    online.ownID = '';
    online.remoteID = '';
    online.khets = {};
    online.screens = [];
    online.khetLoadingProgress = 0;
    online.khetLoadingGoal = 0;
    online.khetsAreLoaded = false;
    online.peer = null;
    online.connectedPeers = new Map();
    online.remoteAvatars = new Map();
    online.pendingGltfData = new Map();
    online.khetGltfDataLoaded = new Map();
    online.expectedChunk = null;
    online.requestedKhets = new Set();
    online.gltfDataPromises = new Map();
    online.gltfDataResolvers = new Map();
    online.remoteAvatarQueue = new Map();
    online.latestPositions = new Map();
    online.peerPrincipals = new Map();
    online.peerLabels = new Map();
    online.sessionPrincipals = null;
    online.khetQueue = [];
    online.currentKhetId = null;
    online.networkMode = false;
    online.pendingHostId = '';
    peers.length = 0;
}

async function openHomePeer(ownId = GUEST_ID) {
    online.openPeer();
    const peer = peers.at(-1);
    peer.emit('open', ownId);
    return peer;
}

async function finishOutgoingJoin(peer) {
    const conn = peer.outgoing.at(-1);
    expect(conn).toBeTruthy();
    conn.emit('open');
    conn.emit('open');
    return conn;
}

describe('TreeHouse invite join handshake', () => {
    beforeEach(() => {
        installDom();
        resetTopBarStatus();
        resetOnline();
        nodeSettings.nodeType = 0;
        nodeSettings.nodeId = 'TreeHouse';
        nodeSettings.nodeOwner = null;
        nodeSettings.peerNetworkAllowed = true;
        nodeSettings.localKhets = {};
        nodeSettings.exportNodeConfig = async () => ({
            type: 1,
            owner: HOST_ID,
            totalSize: 0,
        });
    });

    afterEach(() => {
        resetOnline();
    });

    it('does not dial the invite host while Home still treats the visitor as a local host', async () => {
        online.quickConnect = true;
        online.remoteID = HOST_ID;

        const peer = await openHomePeer();

        expect(online.isHosting).toBe(true);
        expect(online.isJoined).toBe(false);
        expect(peer.outgoing).toHaveLength(0);
        expect(online.connectedPeers.size).toBe(0);
    });

    it('joins as guest after Connect even when PeerJS was already open on Home', async () => {
        online.quickConnect = true;
        online.remoteID = HOST_ID;
        const peer = await openHomePeer();

        nodeSettings.nodeType = 1;
        online.joinRemoteTreehouse();

        expect(online.isHosting).toBe(false);
        expect(online.isJoined).toBe(true);
        expect(peer.outgoing).toHaveLength(1);
        expect(peer.outgoing[0].peer).toBe(HOST_ID);

        const conn = await finishOutgoingJoin(peer);
        await online.incomingData(HOST_ID, {
            type: 'init',
            value: { type: 1, owner: HOST_ID, totalSize: 12, peerNetworkAllowed: true },
        });

        expect(nodeSettings.nodeOwner).toBe(HOST_ID);
        expect(conn.sent).toContainEqual({ type: 'request-khetlist', value: '' });
    });

    it('accepts host khetlist and avatars only after the guest role is applied', async () => {
        online.quickConnect = true;
        online.remoteID = HOST_ID;
        await openHomePeer();

        await online.incomingData(HOST_ID, {
            type: 'init',
            value: { type: 1, owner: HOST_ID, totalSize: 4 },
        });
        expect(nodeSettings.nodeOwner).toBeNull();

        nodeSettings.nodeType = 1;
        online.joinRemoteTreehouse();
        const peer = peers.at(-1);
        const conn = await finishOutgoingJoin(peer);

        await online.incomingData(HOST_ID, {
            type: 'init',
            value: { type: 1, owner: HOST_ID, totalSize: 4 },
        });
        await online.incomingData(HOST_ID, {
            type: 'khetlist',
            value: {
                'avatar-1': { khetId: 'avatar-1', khetType: 'Avatar', gltfDataSize: 4 },
            },
        });
        await online.incomingData(HOST_ID, {
            type: 'avatars',
            value: { [HOST_ID]: 'avatar-1' },
        });

        expect(online.khets['avatar-1']).toBeTruthy();
        expect(online.khetsAreLoaded).toBe(true);
        expect(online.remoteAvatarQueue.get(HOST_ID)).toBe('avatar-1');
        expect(conn.sent.some((msg) => msg.type === 'request-khetlist')).toBe(true);
    });

    it('marks an empty host khetlist as a finished download', async () => {
        online.quickConnect = true;
        online.remoteID = HOST_ID;
        await openHomePeer();
        nodeSettings.nodeType = 1;
        online.joinRemoteTreehouse();
        const peer = peers.at(-1);
        await finishOutgoingJoin(peer);

        await online.incomingData(HOST_ID, {
            type: 'init',
            value: { type: 1, owner: HOST_ID, totalSize: 0 },
        });
        await online.incomingData(HOST_ID, {
            type: 'khetlist',
            value: {},
        });

        expect(online.khetsAreLoaded).toBe(true);
        expect(currentTopBarStatus().mode).toBe('idle');
        expect(document.getElementById('enter-treehouse-btn').disabled).toBe(false);
    });

    it('reconnects when a premature host-mode connection dropped the invite handshake', async () => {
        online.quickConnect = true;
        online.remoteID = HOST_ID;
        const peer = await openHomePeer();

        const stale = createConn(HOST_ID);
        online.addConnection(stale);
        stale.emit('open');
        await Promise.resolve();
        await online.incomingData(HOST_ID, {
            type: 'init',
            value: { type: 1, owner: HOST_ID, totalSize: 4 },
        });
        expect(nodeSettings.nodeOwner).toBeNull();
        expect(online.isHosting).toBe(true);

        nodeSettings.nodeType = 1;
        online.joinRemoteTreehouse();

        expect(online.isJoined).toBe(true);
        expect(peer.outgoing).toHaveLength(1);
        const conn = await finishOutgoingJoin(peer);
        await online.incomingData(HOST_ID, {
            type: 'init',
            value: { type: 1, owner: HOST_ID, totalSize: 4 },
        });

        expect(nodeSettings.nodeOwner).toBe(HOST_ID);
        expect(conn.sent).toContainEqual({ type: 'request-khetlist', value: '' });
    });

    it('lets a host greet a second guest after the first guest leaves', async () => {
        nodeSettings.nodeType = 0;
        await openHomePeer(HOST_ID);
        expect(online.isHosting).toBe(true);

        const first = createConn('guest-a');
        online.addConnection(first);
        first.emit('open');
        await vi.waitFor(() => {
            expect(first.sent.some((msg) => msg.type === 'init')).toBe(true);
        });

        first.close();
        expect(online.isHosting).toBe(true);
        expect(online.connectedPeers.size).toBe(0);

        const second = createConn('guest-b');
        online.addConnection(second);
        second.emit('open');
        await vi.waitFor(() => {
            expect(second.sent.some((msg) => msg.type === 'init')).toBe(true);
        });
        expect(second.sent.some((msg) => msg.type === 'avatars')).toBe(true);
        expect(second.sent.some((msg) => msg.type === 'screenlist')).toBe(true);
    });

    it('sends and accepts lightweight screen metadata for TreeHouse visitors', async () => {
        online.quickConnect = true;
        online.remoteID = HOST_ID;
        await openHomePeer();
        nodeSettings.nodeType = 1;
        online.joinRemoteTreehouse();
        const peer = peers.at(-1);
        const conn = await finishOutgoingJoin(peer);

        await online.incomingData(HOST_ID, {
            type: 'init',
            value: { type: 1, owner: HOST_ID, totalSize: 0 },
        });
        expect(conn.sent).toContainEqual({ type: 'request-screenlist', value: '' });

        const screens = [{
            id: 'screen-1',
            url: 'https://example.com/clip.mp4',
            mode: 'video',
            title: 'Billboard',
        }];
        await online.incomingData(HOST_ID, { type: 'screenlist', value: screens });
        expect(online.screens).toEqual(screens);
    });

    it('lets a host greet two guests who are connected at the same time', async () => {
        nodeSettings.nodeType = 0;
        await openHomePeer(HOST_ID);

        const first = createConn('guest-a');
        const second = createConn('guest-b');
        online.addConnection(first);
        online.addConnection(second);
        first.emit('open');
        second.emit('open');

        await vi.waitFor(() => {
            expect(first.sent.some((msg) => msg.type === 'init')).toBe(true);
            expect(second.sent.some((msg) => msg.type === 'init')).toBe(true);
        });
        expect(online.isHosting).toBe(true);
        expect(online.connectedPeers.size).toBe(2);
    });

    it('keeps a non-invite Home peer in host mode', async () => {
        const peer = await openHomePeer(HOST_ID);
        expect(online.quickConnect).toBe(false);
        expect(online.isHosting).toBe(true);
        expect(online.isJoined).toBe(false);
        expect(peer.outgoing).toHaveLength(0);
    });

    it('receives host init through the data channel after a single open event', async () => {
        online.quickConnect = true;
        online.remoteID = HOST_ID;
        await openHomePeer();
        nodeSettings.nodeType = 1;
        online.joinRemoteTreehouse();
        const peer = peers.at(-1);
        const conn = peer.outgoing.at(-1);
        expect(conn).toBeTruthy();
        conn.emit('open');
        await vi.waitFor(() => {
            expect(conn.sent.some((msg) => msg.type === 'request-init')).toBe(true);
        });

        conn.emit('data', {
            type: 'init',
            value: { type: 1, owner: HOST_ID, totalSize: 0, ownerUsername: 'Ada' },
        });
        await vi.waitFor(() => {
            expect(nodeSettings.nodeOwner).toBe('Ada');
        });
        expect(conn.sent).toContainEqual({ type: 'request-khetlist', value: '' });
    });

    it('loads host khets, screens, and atmosphere for a joining friend', async () => {
        online.quickConnect = true;
        online.remoteID = HOST_ID;
        await openHomePeer();
        nodeSettings.nodeType = 1;
        online.joinRemoteTreehouse();
        const peer = peers.at(-1);
        const conn = await finishOutgoingJoin(peer);

        await online.incomingData(HOST_ID, {
            type: 'init',
            value: {
                type: 1,
                owner: HOST_ID,
                ownerUsername: 'Ada',
                totalSize: 4,
                avatarMode: 'allow_custom',
            },
        });
        await online.incomingData(HOST_ID, {
            type: 'khetlist',
            value: {
                'room-1': { khetId: 'room-1', khetType: 'SceneObject', gltfDataSize: 4 },
            },
        });
        await online.incomingData(HOST_ID, {
            type: 'screenlist',
            value: [{ id: 'screen-1', url: 'https://example.com', mode: 'iframe', title: 'Board' }],
        });
        await online.incomingData(HOST_ID, {
            type: 'atmosphere',
            value: { skyPreset: 'day' },
        });

        expect(online.nodeConfig.ownerUsername).toBe('Ada');
        expect(online.khets['room-1']).toBeTruthy();
        expect(online.khetsAreLoaded).toBe(true);
        expect(online.screens).toEqual([{ id: 'screen-1', url: 'https://example.com', mode: 'iframe', title: 'Board' }]);
        expect(online.atmosphere).toEqual({ skyPreset: 'day' });
        expect(conn.sent.some((msg) => msg.type === 'request-khetlist')).toBe(true);
    });

    it('rejects a visitor when the host TreeHouse is closed', async () => {
        nodeSettings.nodeType = 0;
        nodeSettings.peerNetworkAllowed = false;
        await openHomePeer(HOST_ID);

        const guest = createConn('guest-closed');
        online.addConnection(guest);
        guest.emit('open');
        await vi.waitFor(() => {
            expect(guest.sent.some((msg) => msg.type === 'join-rejected')).toBe(true);
        });
        expect(guest.sent.some((msg) => msg.type === 'init')).toBe(false);
    });

    it('asks the host to resend missing TreeHouse chunks instead of stalling', async () => {
        online.quickConnect = true;
        online.remoteID = HOST_ID;
        await openHomePeer();
        nodeSettings.nodeType = 1;
        online.joinRemoteTreehouse();
        const peer = peers.at(-1);
        const conn = await finishOutgoingJoin(peer);
        online.currentKhetId = 'room-1';
        online.pendingGltfData.set('room-1', {
            chunks: new Map([[0, new Uint8Array([1])]]),
            receivedChunks: 1,
            totalChunks: 2,
            totalSize: 2,
            hash: 'abc',
        });

        await online.incomingData(HOST_ID, {
            type: 'gltfdata-chunk-end',
            value: { khetId: 'room-1' },
        });

        expect(conn.sent.some((msg) => msg.type === 'request-missing-chunks'
            && msg.value.khetId === 'room-1'
            && msg.value.missingChunks.includes(1))).toBe(true);
    });
});
