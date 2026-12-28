/** PeerJS mesh: connections, remote avatars, TreeHouse handshake, and asset sync. */

import Peer from 'peerjs';
import { nodeSettings } from '../runtime/nodeState.js';
import { getUserNodeActor } from '../nodes/nodeManager.js';
import { Principal } from '@icp-sdk/core/principal';
import { sceneObjects, viewerState } from '../runtime/sceneContext.js';
import { avatarState } from '../avatars/avatar.js';
import { userIsInWorld } from '../ui/menuEvents.js';
import { user } from '../runtime/userState.js';
import { khetController } from '../khet/controller.js';
import { loadKhetMeshOnly } from '../khet/load.js';
import { saveToCache, getFromCache } from '../storage/idbCache.js';
import { loadTreehouseScreens } from '../storage/treehouseStore.js';
import { createLogger } from '../utils/logger.js';
import {
    PEER_ID_UNAVAILABLE,
    PEER_ID_WAITING,
    setPeerIdDisplay,
} from './peerDisplay.js';
import { shouldAnnouncePeer, tabIsVisible } from '../nodes/cycleGuards.js';
import { restoreTexturesFromPeer, serializeTexturesForPeer, restoreTexturesFromCache } from '../materials/materialConfig.js';
import { applyKhetMaterials } from '../materials/applyMaterial.js';
import { localPeerOptions } from './localDevOverrides.js';
import {
    clearTopBarProgress,
    showTopBarError,
    showTopBarProgress,
} from '../ui/topBarStatus.js';

const log = createLogger('peermesh');

let chatHandler = () => {};
let dmHandler = () => {};
let peerPresenceHandler = () => {};
const announcedPeers = new Set();
const mutedPeerIds = new Set();
const mutedPrincipals = new Set();

/** Receive inbound peer chat without importing chat.js. */
export function setChatHandler(handler) {
    chatHandler = typeof handler === 'function' ? handler : () => {};
}

/** Join/leave notices for chat, without importing chat.js. */
export function setPeerPresenceHandler(handler) {
    peerPresenceHandler = typeof handler === 'function' ? handler : () => {};
}

export function setDmHandler(handler) {
    dmHandler = typeof handler === 'function' ? handler : () => {};
}

export function setMutedPeers({ peerIds = [], principals = [] } = {}) {
    mutedPeerIds.clear();
    mutedPrincipals.clear();
    peerIds.forEach((id) => mutedPeerIds.add(id));
    principals.forEach((id) => mutedPrincipals.add(id));
}

export function isPeerMuted(peerId) {
    if (mutedPeerIds.has(peerId)) return true;
    const principal = online.peerPrincipals.get(peerId);
    return Boolean(principal && mutedPrincipals.has(principal));
}

function prepareForSending(khet) {
    const prepared = { ...khet };
    if (typeof prepared.gltfDataSize === 'bigint') {
        prepared.gltfDataSize = prepared.gltfDataSize.toString();
    }
    if (Array.isArray(prepared.gltfDataRef) && prepared.gltfDataRef.length === 1 &&
        Array.isArray(prepared.gltfDataRef[0]) && prepared.gltfDataRef[0].length === 3) {
        const [principal, blobId, size] = prepared.gltfDataRef[0];
        prepared.gltfDataRef = [[principal.toText(), blobId, size.toString()]];
    }
    if (prepared.textures) {
        prepared.textures = serializeTexturesForPeer(prepared.textures);
    }
    return prepared;
}

function restoreAfterReceiving(khet) {
    if (typeof khet.gltfDataSize === 'string') {
        khet.gltfDataSize = BigInt(khet.gltfDataSize);
    }
    if (Array.isArray(khet.gltfDataRef) && khet.gltfDataRef.length === 1 &&
        Array.isArray(khet.gltfDataRef[0]) && khet.gltfDataRef[0].length === 3) {
        const [principalText, blobId, sizeStr] = khet.gltfDataRef[0];
        khet.gltfDataRef = [[Principal.fromText(principalText), blobId, BigInt(sizeStr)]];
    }
    if (khet.gltfData instanceof ArrayBuffer) {
        khet.gltfData = new Uint8Array(khet.gltfData);
    }
    if (khet.textures) {
        khet.textures = restoreTexturesFromPeer(khet.textures);
    }
    return khet;
}

function updateDownloadBar(percentage) {
    const downloadBar = typeof document !== 'undefined' ? document.getElementById('download-bar') : null;
    if (percentage >= 100) {
        if (downloadBar) downloadBar.innerText = 'Download finished';
        clearTopBarProgress('peer-download');
    } else {
        if (downloadBar) downloadBar.innerText = `Downloading Node Data at ${Math.round(percentage)}%`;
        showTopBarProgress({
            id: 'peer-download',
            label: 'Downloading world…',
            percent: percentage,
        });
    }
}

function setDownloadContainerVisible(visible) {
    const downloadContainer = typeof document !== 'undefined' ? document.getElementById('download-container') : null;
    if (downloadContainer) downloadContainer.style.display = visible ? 'block' : 'none';
}

export function asUint8Array(data) {
    if (!data) return null;
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data)) {
        return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    }
    if (Array.isArray(data)) return new Uint8Array(data);
    return null;
}

const boundConnections = new WeakSet();
const greetedConnections = new WeakSet();

const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB per chunk

function splitIntoChunks(data, chunkSize) {
    const chunks = [];
    const totalChunks = Math.ceil(data.byteLength / chunkSize);
    for (let i = 0; i < totalChunks; i++) {
        const start = i * chunkSize;
        const end = Math.min(start + chunkSize, data.byteLength);
        chunks.push(data.slice(start, end));
    }
    return chunks;
}

async function computeSHA256(data) {
    const buffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buffer))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
}

export const online = {
    connected: false,
    quickConnect: false,
    isHosting: false,
    isJoined: false,
    ownID: "",
    remoteID: "",
    khets: {},
    screens: [],
    lights: [],
    outlinerFolders: [],
    khetSceneMeta: [],
    atmosphere: null,
    nodeConfig: null,
    behaviors: [],
    interactions: [],
    interactionStates: [],
    worldState: [],
    portals: [],
    khetLoadingProgress: 0,
    khetLoadingGoal: 0,
    khetsAreLoaded: false,
    joinRejectedReason: '',
    peer: null,
    connectedPeers: new Map(),
    remoteAvatars: new Map(),
    lastSendTime: 0,
    pendingGltfData: new Map(),
    khetGltfDataLoaded: new Map(),
    expectedChunk: null,
    requestedKhets: new Set(),
    gltfDataPromises: new Map(),
    gltfDataResolvers: new Map(), // Added to store resolve/reject functions
    remoteAvatarQueue: new Map(),
    latestPositions: new Map(), // peerId => { position, quaternion }
    peerPrincipals: new Map(),
    peerLabels: new Map(),
    friendPrincipals: new Set(),
    khetQueue: [],
    currentKhetId: null,
    networkMode: false,
    peerOpenTimer: null,
    nearbyPeers: new Set(),
    lastPeerAnnounceAt: new Map(),
    pendingHostId: "",
    
    async openPeerForNetwork() {
        this.networkMode = true;
        if (!this.peer) this.openPeer(); // Reuse existing PeerJS setup
    },

    async connectToNearbyPeers() {
        // Nearby players are IC principals, not PeerJS IDs. Announce our PeerJS ID
        // via canister signaling so peers can dial the broker ID correctly.
        if (!tabIsVisible()) return;
        const actor = await getUserNodeActor();
        if (!actor || !this.ownID) return;

        const nearby = await actor.getNearbyPlayers(5);
        this.nearbyPeers = new Set(nearby.map(p => p.toText()));

        for (const principal of nearby) {
            const principalText = principal.toText();
            if (principalText === user.getUserPrincipal()) continue;
            const peerId = this.peerIdForPrincipal(principalText);
            const connected = Boolean(peerId && this.connectedPeers.has(peerId));
            if (!shouldAnnouncePeer({
                connected,
                lastAnnouncedAt: this.lastPeerAnnounceAt.get(principalText) || 0,
            })) {
                continue;
            }
            try {
                await actor.sendSignalingMessage(
                    principal,
                    JSON.stringify({
                        type: 'peer-announce',
                        peerId: this.ownID,
                        principal: user.getUserPrincipal() || '',
                    })
                );
                this.lastPeerAnnounceAt.set(principalText, Date.now());
            } catch (err) {
                log.warn('Failed to announce peer ID to', principalText, err);
            }
        }
    },

    async handleSignaling() {
        if (!tabIsVisible()) return;
        const actor = await getUserNodeActor();
        if (!actor || !this.peer) return;

        const messages = await actor.getSignalingMessages();
        for (const [from, msg] of messages) {
            let parsed;
            try {
                parsed = JSON.parse(msg);
            } catch {
                continue;
            }
            // Accept PeerJS IDs advertised over the canister signaling channel.
            if (parsed.type === 'peer-announce' && typeof parsed.peerId === 'string') {
                const peerId = parsed.peerId;
                if (typeof parsed.principal === 'string' && parsed.principal) {
                    this.peerPrincipals.set(peerId, parsed.principal);
                    this.peerLabels.set(peerId, parsed.principal);
                }
                if (peerId === this.ownID || this.connectedPeers.has(peerId)) continue;
                const conn = this.peer.connect(peerId);
                conn.on('open', () => this.addConnection(conn));
            }
        }
    },

    markPeerUnavailable: function (reason) {
        if (this.peerOpenTimer) {
            clearTimeout(this.peerOpenTimer);
            this.peerOpenTimer = null;
        }
        if (this.ownID) return;
        if (this.peer && !this.peer.destroyed) {
            try { this.peer.destroy(); } catch { /* already closed */ }
        }
        this.peer = null;
        setPeerIdDisplay(PEER_ID_UNAVAILABLE);
        if (reason) log.error('PeerJS unavailable:', reason);
        showTopBarError('Peer connection unavailable. Refresh and try again.', { autoClearMs: 8000 });
    },

    /** Keep host/guest flags aligned with the current node type. */
    applyNodePeerRole: function () {
        if (nodeSettings.nodeType === 0) {
            this.isHosting = true;
            this.isJoined = false;
        } else if (nodeSettings.nodeType === 1) {
            this.isHosting = false;
            this.isJoined = true;
        } else if (nodeSettings.nodeType === 2) {
            this.isHosting = true;
            this.isJoined = false;
            this.networkMode = true;
        } else if (nodeSettings.nodeType === 3) {
            this.isHosting = false;
            this.isJoined = true;
            this.networkMode = true;
        } else {
            this.isHosting = false;
            this.isJoined = false;
        }
    },

    hostScreenList: function () {
        if (typeof this.getHostScreens === 'function') {
            const live = this.getHostScreens();
            if (Array.isArray(live)) return live;
        }
        if (nodeSettings.nodeType === 0) return loadTreehouseScreens();
        return Array.isArray(this.screens) ? this.screens : [];
    },

    resetInviteDownloadState: function () {
        this.khets = {};
        this.screens = [];
        this.khetsAreLoaded = false;
        this.joinRejectedReason = '';
        this.khetLoadingProgress = 0;
        this.khetLoadingGoal = 0;
        this.khetQueue = [];
        this.currentKhetId = null;
        this.expectedChunk = null;
        this.requestedKhets.clear();
        this.pendingGltfData.clear();
        this.khetGltfDataLoaded.clear();
        this.gltfDataPromises.clear();
        this.gltfDataResolvers.clear();
        this.remoteAvatarQueue.clear();
        clearTopBarProgress('peer-download');
    },

    /**
     * Dial the invite host only after this client is a joined guest.
     * Home still opens PeerJS as a local TreeHouse host, so connecting earlier
     * would drop the host's init/khet handshake.
     */
    maybeConnectInviteHost: function () {
        if (!this.quickConnect || !this.remoteID || !this.isJoined) return;
        if (!this.peer || this.peer.destroyed || !this.ownID) return;

        if (this.pendingHostId === this.remoteID) return;

        const existing = this.connectedPeers.get(this.remoteID);
        if (existing) {
            const handshakeMissing = !nodeSettings.nodeOwner;
            if (!handshakeMissing) return;
            // Keep an in-flight dial; only rebuild a stale open connection.
            if (!existing.open || this.pendingHostId === this.remoteID) return;
            try { existing.close(); } catch { /* already closed */ }
            if (this.connectedPeers.get(this.remoteID) === existing) {
                this.removeConnection(this.remoteID, existing);
            }
            this.resetInviteDownloadState();
        }

        this.connectToHost(this.remoteID);
    },

    /** Switch an already-open Home peer into guest mode and start the invite handshake. */
    joinRemoteTreehouse: function () {
        this.applyNodePeerRole();
        this.openPeer();
    },

    openPeer: function () {
        this.applyNodePeerRole();

        if (this.ownID) {
            setPeerIdDisplay(this.ownID);
            this.maybeConnectInviteHost();
            return;
        }
        if (this.peer && !this.peer.destroyed) {
            setPeerIdDisplay(PEER_ID_WAITING);
            return;
        }

        setPeerIdDisplay(PEER_ID_WAITING);

        try {
            this.peer = new Peer(localPeerOptions());
        } catch (error) {
            this.peer = null;
            this.markPeerUnavailable(error);
            return;
        }

        this.peer.on('connection', (conn) => this.addConnection(conn));
        this.peer.on('open', (id) => {
            if (this.peerOpenTimer) {
                clearTimeout(this.peerOpenTimer);
                this.peerOpenTimer = null;
            }
            this.ownID = id;
            log.debug("ownID: " + this.ownID);
            setPeerIdDisplay(this.ownID);
            this.maybeConnectInviteHost();
            import('../treehouse/treehouseHostAd.js').then(({ advertiseTreehouseHost }) => advertiseTreehouseHost()).catch(() => {});
        });
        this.peer.on('error', (err) => {
            log.error('PeerJS error:', err);
            if (!this.ownID) this.markPeerUnavailable(err);
        });
        this.peer.on('disconnected', () => {
            if (!this.ownID) this.markPeerUnavailable('disconnected');
        });

        if (this.peerOpenTimer) clearTimeout(this.peerOpenTimer);
        this.peerOpenTimer = setTimeout(() => {
            if (!this.ownID) this.markPeerUnavailable('Timed out waiting for PeerJS');
        }, 12000);
    },

    hostJoinBlockReason: async function () {
        if (nodeSettings.nodeType !== 0) {
            return 'This TreeHouse is not hosting right now.';
        }
        if (!nodeSettings.peerNetworkAllowed) {
            return 'This TreeHouse is closed.';
        }
        try {
            const { loadTreehouseLifecycle } = await import('../storage/treehouseStore.js');
            const { liveJoinAllowed, liveJoinBlockMessage } = await import('../world/worldLifecycle.js');
            const lifecycle = loadTreehouseLifecycle();
            if (!liveJoinAllowed(lifecycle)) {
                return liveJoinBlockMessage(lifecycle) || 'This world is not open for live visitors.';
            }
        } catch (error) {
            log.warn('Could not read TreeHouse lifecycle for join check', error);
        }
        return '';
    },

    greetGuest: async function (conn) {
        const peerId = conn.peer;
        const blocked = await this.hostJoinBlockReason();
        if (blocked) {
            try { conn.send({ type: 'join-rejected', value: { reason: blocked } }); } catch { /* ignore */ }
            try { conn.close(); } catch { /* ignore */ }
            this.removeConnection(peerId, conn);
            return;
        }
        const otherPeers = [...this.connectedPeers.keys()].filter(id => id !== peerId);
        conn.send({ type: "peerList", value: otherPeers });
        const nodeConfig = await nodeSettings.exportNodeConfig();
        conn.send({ type: "init", value: nodeConfig });

        const avatarData = {};
        for (const [id, remote] of this.remoteAvatars.entries()) {
            avatarData[id] = remote.avatarId;
        }
        if (avatarState.selectedAvatarId && avatarState.selectedAvatarId !== 'viewer') {
            avatarData[this.ownID] = avatarState.selectedAvatarId;
        }
        conn.send({ type: "avatars", value: avatarData });
        conn.send({ type: "screenlist", value: this.hostScreenList() });
        conn.send({ type: 'atmosphere', value: viewerState.environment || null });
        conn.send({ type: 'lightlist', value: (await import('../runtime/worldLights.js')).worldLightRuntime.definitions() });
        conn.send({
            type: 'outlinerfolders',
            value: (await import('../editor/outlinerPersist.js')).currentOutlinerFolders(),
        });
        conn.send({
            type: 'khetscenemeta',
            value: (await import('../editor/outlinerPersist.js')).currentKhetSceneMeta(),
        });
        const portals = await import('../runtime/portals.js');
        conn.send({ type: 'portallist', value: portals.portalRuntime.manager?.definitions?.().filter((item) => !item.mobile) || [] });
        const behaviors = await import('../runtime/behaviors.js');
        conn.send({ type: 'behaviorlist', value: behaviors.behaviorRuntime.definitions() });
        conn.send({ type: 'behaviorstate', value: behaviors.behaviorRuntime.snapshotStates() });
        const interactions = await import('../runtime/interactions.js');
        conn.send({ type: 'interactionlist', value: interactions.interactionRuntime.definitions() });
        const emitRuntime = await import('../interactions/emitRuntime.js');
        conn.send({ type: 'interactionstate', value: emitRuntime.snapshotInteractionStates() });
        const worldState = await import('../interactions/worldStateRuntime.js');
        conn.send({ type: 'worldstate', value: worldState.snapshotPersistentWorldState() });
        import('../world/worldRuntime.js').then(({ currentLifecycle }) => {
            conn.send({ type: 'world-lifecycle', value: currentLifecycle() });
        }).catch(() => {});
    },

    greetHost: async function (conn) {
        if (avatarState.selectedAvatarId) {
            conn.send({ type: "avatar", value: avatarState.selectedAvatarId });
        }
        if (String(avatarState.selectedAvatarId || '').startsWith('custom:')) {
            const customKhet = (await import('../khet/controller.js')).khetController.getKhet(avatarState.selectedAvatarId);
            if (customKhet?.gltfData) {
                conn.send({
                    type: 'custom-avatar-data',
                    value: {
                        avatarId: avatarState.selectedAvatarId,
                        name: customKhet.name || 'Custom avatar',
                        bytes: customKhet.gltfData,
                    },
                });
            }
        }
        conn.send({ type: 'request-init', value: '' });
    },

    addConnection: function (conn) {
        const peerId = conn.peer;
        this.connectedPeers.set(peerId, conn);
        this.connected = true;
        if (boundConnections.has(conn)) {
            if (conn.open) this.onConnectionOpen(conn);
            return;
        }
        boundConnections.add(conn);
        const onOpen = () => this.onConnectionOpen(conn);
        conn.on('open', onOpen);
        conn.on('data', (data) => this.incomingData(peerId, data));
        conn.on('close', () => {
            if (this.pendingHostId === peerId) this.pendingHostId = "";
            this.removeConnection(peerId, conn);
        });
        if (conn.open) onOpen();
    },

    onConnectionOpen: async function (conn) {
        if (greetedConnections.has(conn)) return;
        greetedConnections.add(conn);
        const peerId = conn.peer;
        if (this.pendingHostId === peerId) this.pendingHostId = "";
        log.debug(`Connected to ${peerId}`);
        if (!announcedPeers.has(peerId)) {
            announcedPeers.add(peerId);
            peerPresenceHandler('joined', peerId);
        }
        if (this.isHosting) {
            await this.greetGuest(conn);
        } else {
            await this.greetHost(conn);
        }
    },

    removeConnection: function (peerId, conn = null) {
        if (conn && this.connectedPeers.get(peerId) !== conn) return;
        this.connectedPeers.delete(peerId);
        const remote = this.remoteAvatars.get(peerId);
        if (remote && remote.mesh) viewerState.scene.remove(remote.mesh);
        this.remoteAvatars.delete(peerId);
        this.remoteAvatarQueue.delete(peerId);
        log.debug(`Disconnected from ${peerId}`);
        if (announcedPeers.has(peerId)) {
            announcedPeers.delete(peerId);
            peerPresenceHandler('left', peerId);
        }
        if (this.connectedPeers.size === 0) {
            this.connected = false;
            this.applyNodePeerRole();
        }
        import('../world/worldRuntime.js').then(({ tickLifecycle }) => tickLifecycle()).catch(() => {});
    },

    connectToHost: function (hostId) {
        if (!hostId || !this.peer || this.connectedPeers.has(hostId) || this.pendingHostId === hostId) return;
        this.pendingHostId = hostId;
        this.joinRejectedReason = '';
        const conn = this.peer.connect(hostId);
        // Bind data/close immediately. Waiting until `open` can drop the host init.
        this.addConnection(conn);
        const enterBtn = typeof document !== 'undefined' ? document.getElementById('enter-treehouse-btn') : null;
        if (enterBtn) enterBtn.disabled = true;
    },

    waitForRemoteWorld: async function (options = {}) {
        const { waitForRemoteTreehouseWorld } = await import('../treehouse/treehouseJoin.js');
        return waitForRemoteTreehouseWorld(this, options);
    },

    requestGltfData(khetId) {
        const promise = new Promise((resolve, reject) => {
            this.gltfDataResolvers.set(khetId, { resolve, reject }); // Store resolvers
            if (this.isJoined && this.connectedPeers.size > 0) {
                const hostConn = this.connectedPeers.values().next().value;
                if (hostConn) {
                    this.requestedKhets.add(khetId);
                    this.pendingGltfData.set(khetId, { 
                        chunks: new Map(), 
                        totalChunks: 0, 
                        totalSize: 0, 
                        receivedChunks: 0, 
                        hash: null 
                    });
                    hostConn.send({ type: "request-gltfdata", value: khetId });
                    log.debug(`Sent request-gltfdata for ${khetId} to host ${hostConn.peer}`);
                    this.currentKhetId = khetId;
                    setTimeout(() => {
                        const resolvers = this.gltfDataResolvers.get(khetId);
                        if (!resolvers) return;
                        resolvers.reject(new Error(`Timed out waiting for ${khetId}`));
                        this.gltfDataResolvers.delete(khetId);
                        if (this.currentKhetId === khetId) this.currentKhetId = null;
                        this.processNextKhet();
                    }, 30000);
                } else {
                    log.error("No host connection available");
                    reject("No host connection");
                    this.gltfDataResolvers.delete(khetId);
                    this.currentKhetId = null;
                    this.processNextKhet();
                }
            } else {
                log.error("Not joined or no peers connected");
                reject("Not joined or no peers connected");
                this.gltfDataResolvers.delete(khetId);
                this.currentKhetId = null;
                this.processNextKhet();
            }
        });
        this.gltfDataPromises.set(khetId, promise);
        return promise;
    },

    processNextKhet: function () {
        if (this.khetQueue.length > 0 && !this.currentKhetId) {
            const nextKhetId = this.khetQueue.shift();
            log.debug(`Processing next khet: ${nextKhetId}`);
            this.requestGltfData(nextKhetId);
        } else if (this.khetQueue.length === 0) {
            log.debug("Khet queue is empty");
        }
    },

    incomingData: async function (peerId, data) {
        log.debug(`Received from ${peerId}:`, data instanceof Uint8Array ? `Uint8Array(${data.length})` : data);
        if (typeof data === 'object' && data.type) {
            switch (data.type) {
                case "join-rejected":
                    if (this.isJoined) {
                        this.joinRejectedReason = String(data.value?.reason || 'This TreeHouse is not open for visitors.');
                        showTopBarError(this.joinRejectedReason);
                        import('../ui/dialogs.js').then(({ showNoticeDialog }) => {
                            showNoticeDialog({
                                title: 'TreeHouse unavailable',
                                message: this.joinRejectedReason,
                            });
                        }).catch(() => {});
                    }
                    break;

                case "request-init":
                    if (this.isHosting) {
                        const conn = this.connectedPeers.get(peerId);
                        if (conn) await this.greetGuest(conn);
                    }
                    break;

                case "init":
                    if (this.isJoined) {
                        log.debug("Node Configuration received, asking for khetlist");
                        this.joinRejectedReason = '';
                        this.khetLoadingProgress = 0;
                        this.khetLoadingGoal = data.value.totalSize;
                        this.nodeConfig = data.value;
                        nodeSettings.importNodeConfig(data.value);
                        if (nodeSettings.nodeType === 1 && this.remoteID) {
                            import('../treehouse/visitedTreehouses.js').then(({ rememberVisitedTreehouse }) => {
                                rememberVisitedTreehouse({
                                    peerId: this.remoteID,
                                    label: data.value.ownerUsername
                                        ? `${data.value.ownerUsername}'s TreeHouse`
                                        : (nodeSettings.remoteTreehouseLabel || undefined),
                                    ownerPrincipal: data.value.ownerPrincipal || '',
                                    ownerUsername: data.value.ownerUsername || '',
                                });
                            }).catch(() => {});
                        }
                        setDownloadContainerVisible(true);
                        showTopBarProgress({ id: 'peer-download', label: 'Downloading world…', percent: 0 });
                        this.send("request-khetlist", "", peerId);
                        this.send("request-screenlist", "", peerId);
                    }
                    break;

                case "request-screenlist":
                    if (this.isHosting) {
                        this.send("screenlist", this.hostScreenList(), peerId);
                    }
                    break;

                case "atmosphere":
                    if (this.isJoined && data.value) {
                        this.atmosphere = data.value;
                        import('../runtime/environment.js').then(({ applyEnvironmentSettings }) => {
                            applyEnvironmentSettings(data.value);
                        }).catch(() => {});
                    }
                    break;

                case "portallist":
                    if (this.isJoined) {
                        this.portals = Array.isArray(data.value) ? data.value : [];
                        import('../runtime/portals.js').then(({ portalRuntime }) => {
                            portalRuntime.applyRemotePortals(this.portals);
                        }).catch(() => {});
                    }
                    break;

                case "portal-retarget":
                    if (this.isJoined && data.value) {
                        import('../runtime/portals.js').then(({ portalRuntime }) => {
                            portalRuntime.applyRemoteRetarget(data.value);
                        }).catch(() => {});
                    }
                    break;

                case "avatar-look":
                    if (data.value) {
                        import('../avatars/customizer.js').then(({ applyRemoteLook }) => {
                            applyRemoteLook(peerId, data.value);
                        }).catch(() => {});
                    }
                    break;

                case "edit-presence":
                    if (data.value) {
                        import('../editor/cobuildRuntime.js').then(({ noteBuilder }) => noteBuilder(data.value)).catch(() => {});
                    }
                    break;

                case "edit-lock":
                    import('../editor/cobuildRuntime.js').then(({ remoteLock }) => remoteLock(data.value)).catch(() => {});
                    break;

                case "edit-unlock":
                    import('../editor/cobuildRuntime.js').then(({ remoteUnlock }) => remoteUnlock(data.value)).catch(() => {});
                    break;

                case "edit-delta":
                    import('../editor/cobuildRuntime.js').then(({ applyRemoteDelta }) => applyRemoteDelta(data.value)).catch(() => {});
                    break;

                case "mobile-portal":
                    if (this.isJoined && data.value) {
                        import('../runtime/portals.js').then(({ portalRuntime }) => {
                            portalRuntime.applyRemoteMobile(data.value);
                        }).catch(() => {});
                    }
                    break;

                case "behaviorlist":
                    if (this.isJoined) {
                        this.behaviors = Array.isArray(data.value) ? data.value : [];
                        import('../runtime/behaviors.js').then(({ behaviorRuntime }) => {
                            behaviorRuntime.replaceAll(this.behaviors);
                        }).catch(() => {});
                    }
                    break;

                case "interactionlist":
                    if (this.isJoined) {
                        this.interactions = Array.isArray(data.value) ? data.value : [];
                        import('../runtime/interactions.js').then(({ interactionRuntime }) => {
                            interactionRuntime.replaceAll(this.interactions);
                        }).catch(() => {});
                    }
                    break;

                case "behaviorstate":
                    if (this.isJoined) {
                        import('../runtime/behaviors.js').then(({ behaviorRuntime }) => {
                            behaviorRuntime.applyStates(data.value);
                        }).catch(() => {});
                    }
                    break;

                case "interactionemit":
                    if ((this.isJoined || this.isHosting) && data.value) {
                        import('../interactions/emitRuntime.js').then(({ applyRemoteInteractionEmit }) => {
                            applyRemoteInteractionEmit(data.value);
                        }).catch(() => {});
                        if (this.isHosting) {
                            for (const [otherId, conn] of this.connectedPeers.entries()) {
                                if (otherId !== peerId) conn.send({ type: 'interactionemit', value: data.value });
                            }
                        }
                    }
                    break;

                case "interactionstate":
                    if (this.isJoined) {
                        this.interactionStates = Array.isArray(data.value) ? data.value : [];
                        import('../interactions/emitRuntime.js').then(({ applyRemoteInteractionStates }) => {
                            applyRemoteInteractionStates(this.interactionStates);
                        }).catch(() => {});
                    }
                    break;

                case "worldstate":
                    if (this.isJoined) {
                        this.worldState = Array.isArray(data.value) ? data.value : [];
                        import('../interactions/worldStateRuntime.js').then(({ worldStateRuntime }) => {
                            worldStateRuntime.replaceAll(this.worldState);
                            worldStateRuntime.applyToScene(this.worldState);
                        }).catch(() => {});
                    }
                    break;

                case "lightlist":
                    if (this.isJoined) {
                        this.lights = Array.isArray(data.value) ? data.value : [];
                        import('../runtime/worldLights.js').then(({ worldLightRuntime }) => {
                            worldLightRuntime.ensure().replaceAll(this.lights);
                        }).catch(() => {});
                    }
                    break;

                case "outlinerfolders":
                    if (this.isJoined) {
                        this.outlinerFolders = Array.isArray(data.value) ? data.value : [];
                        import('../editor/outlinerPersist.js').then(({ setCachedOutlinerFolders }) => {
                            setCachedOutlinerFolders(this.outlinerFolders);
                        }).catch(() => {});
                    }
                    break;

                case "khetscenemeta":
                    if (this.isJoined) {
                        this.khetSceneMeta = Array.isArray(data.value) ? data.value : [];
                        import('../editor/outlinerPersist.js').then(({ applyLoadedSceneState, currentOutlinerFolders }) => {
                            applyLoadedSceneState(this.khets, {
                                folders: currentOutlinerFolders(),
                                sceneMeta: this.khetSceneMeta,
                            });
                        }).catch(() => {});
                    }
                    break;

                case "screenlist":
                    if (this.isJoined) {
                        this.screens = Array.isArray(data.value) ? data.value : [];
                        if (typeof this.onScreenList === 'function') {
                            this.onScreenList(this.screens);
                        }
                    }
                    break;

                case "request-khetlist":
                    if (this.isHosting) {
                        log.debug("Khetlist Request received, sending khets");
                        const preparedKhets = {};
                        for (const [khetId, khet] of Object.entries(nodeSettings.localKhets)) {
                            const { gltfData, ...metadata } = khet;
                            const cachedKhet = await getFromCache(khetId);
                            metadata.textures = restoreTexturesFromCache(metadata.textures, cachedKhet?.textures);
                            preparedKhets[khetId] = prepareForSending(metadata);
                        }
                        this.send("khetlist", preparedKhets, peerId);
                    }
                    break;

                case "khet-material":
                    if (this.isJoined && data.value?.khetId) {
                        const khetId = data.value.khetId;
                        const textures = restoreTexturesFromPeer(data.value.textures);
                        if (this.khets[khetId]) this.khets[khetId].textures = textures;
                        const live = khetController.getKhet(khetId);
                        if (live) live.textures = textures;
                        const mesh = sceneObjects.find((obj) => obj?.userData?.khetId === khetId);
                        if (mesh && live) {
                            applyKhetMaterials(mesh, live).catch((error) => {
                                log.error(`Failed to apply live material for ${khetId}:`, error);
                            });
                        }
                    }
                    break;

                case "khetlist":
                    if (this.isJoined) {
                        log.debug("Khetlist received");
                        const khetsReceived = data.value;
                        for (const [khetId, khet] of Object.entries(khetsReceived)) {
                            const restoredKhet = restoreAfterReceiving(khet);
                            this.khets[khetId] = restoredKhet;
                            if (!restoredKhet.gltfData) {
                                this.khetGltfDataLoaded.set(khetId, false);
                                this.khetQueue.push(khetId);
                            } else {
                                this.khetGltfDataLoaded.set(khetId, true);
                            }
                        }
                        this.khetsAreLoaded = true;
                        this.processNextKhet();
                        this.checkAllKhetsLoaded();
                    }
                    break;

                case "request-gltfdata":
                    if (this.isHosting) {
                        const khetId = data.value;
                        const khet = nodeSettings.getLocalKhet(khetId);

                        // Get 3D data from cache
                        const cachedKhet = await getFromCache(khetId);
                        if (khet && cachedKhet && cachedKhet.gltfData) {
                            khet.gltfData = cachedKhet.gltfData;
                        } else if (!khet?.gltfData) {
                            log.warn(`Khet ${khetId} in localKhets missing gltfData in cache`);
                        }

                        const gltfBytes = asUint8Array(khet?.gltfData);
                        if (!gltfBytes) {
                            this.send('gltfdata-missing', khetId, peerId);
                            break;
                        }
                        // Send 3D data in chunks if available
                        if (khet && gltfBytes) {
                            const conn = this.connectedPeers.get(peerId);
                            if (conn) {
                                const chunks = splitIntoChunks(gltfBytes, CHUNK_SIZE);
                                const totalChunks = chunks.length;
                                const hash = await computeSHA256(gltfBytes);
                                conn.send({
                                    type: "gltfdata-meta",
                                    value: { khetId, totalChunks, totalSize: gltfBytes.byteLength, hash }
                                });
                                log.debug(`Sent gltfdata-meta for ${khetId}: ${totalChunks} chunks, size: ${khet.gltfData.byteLength}, hash: ${hash}`);
                                for (let index = 0; index < totalChunks; index++) {
                                    conn.send({ 
                                        type: "gltfdata-chunk", 
                                        value: { khetId, index, totalChunks } 
                                    });
                                    conn.send(chunks[index]);
                                    log.debug(`Sent chunk ${index + 1}/${totalChunks} for ${khetId}, size: ${chunks[index].length} bytes`);
                                    await new Promise(resolve => setTimeout(resolve, 10));
                                }
                                conn.send({ type: "gltfdata-chunk-end", value: { khetId } });
                                log.debug(`Sent gltfdata-chunk-end for ${khetId}`);
                            }
                        }
                    }
                    break;

                case "gltfdata-missing":
                    if (this.isJoined) {
                        const khetId = data.value;
                        const resolvers = this.gltfDataResolvers.get(khetId);
                        if (resolvers) {
                            resolvers.reject(new Error(`Host is missing 3D data for ${khetId}`));
                            this.gltfDataResolvers.delete(khetId);
                        }
                        this.khetGltfDataLoaded.set(khetId, true);
                        if (this.currentKhetId === khetId) this.currentKhetId = null;
                        this.processNextKhet();
                        this.checkAllKhetsLoaded();
                    }
                    break;

                case "gltfdata-meta":
                    if (this.isJoined && data.value.khetId === this.currentKhetId) {
                        const { khetId, totalChunks, totalSize, hash } = data.value;
                        this.pendingGltfData.set(khetId, {
                            chunks: new Map(),
                            receivedChunks: 0,
                            totalChunks,
                            totalSize,
                            hash
                        });
                        this.khetLoadingGoal = totalSize;
                        this.khetLoadingProgress = 0;
                        log.debug(`Received gltfdata-meta for ${khetId}: ${totalChunks} chunks, size: ${totalSize}, hash: ${hash}`);
                    }
                    break;

                case "gltfdata-chunk":
                    if (this.isJoined && data.value.khetId === this.currentKhetId) {
                        const { khetId, index, totalChunks } = data.value;
                        this.expectedChunk = { khetId, index, totalChunks };
                        log.debug(`Expecting chunk ${index + 1}/${totalChunks} for ${khetId}`);
                    }
                    break;

                case "gltfdata-chunk-end":
                    if (this.isJoined && data.value.khetId === this.currentKhetId) {
                        const khetId = data.value.khetId;
                        const pending = this.pendingGltfData.get(khetId);
                        if (pending && pending.receivedChunks === pending.totalChunks) {
                            log.debug(`Received gltfdata-chunk-end for ${khetId}, all chunks confirmed`);
                            this.finalizeGltfData(khetId);
                        } else {
                            log.debug(`Received gltfdata-chunk-end for ${khetId}, but chunks incomplete: ${pending?.receivedChunks}/${pending?.totalChunks}`);
                            this.recoverMissingChunks(khetId);
                        }
                    }
                    break;

                case "peerList":
                    if (this.isJoined) {
                        const peerList = data.value;
                        for (const otherPeerId of peerList) {
                            if (!this.connectedPeers.has(otherPeerId)) {
                                const conn = this.peer.connect(otherPeerId);
                                conn.on('open', () => this.addConnection(conn));
                            }
                        }
                    }
                    break;

                case "request-missing-chunks":
                    if (this.isHosting) {
                        const { khetId, missingChunks } = data.value;
                        const khet = nodeSettings.getLocalKhet(khetId);
                        const gltfBytes = asUint8Array(khet?.gltfData);
                        if (khet && gltfBytes) {
                            const conn = this.connectedPeers.get(peerId);
                            if (conn) {
                                const chunks = splitIntoChunks(gltfBytes, CHUNK_SIZE);
                                for (const index of missingChunks) {
                                    if (index >= 0 && index < chunks.length) {
                                        conn.send({ 
                                            type: "gltfdata-chunk", 
                                            value: { khetId, index, totalChunks: chunks.length } 
                                        });
                                        conn.send(chunks[index]);
                                        log.debug(`Resent chunk ${index + 1}/${chunks.length} for ${khetId}, size: ${chunks[index].length} bytes`);
                                    }
                                }
                            }
                        }
                    }
                    break;

                case "avatars":
                    if (this.isJoined) {
                        const avatars = data.value;
                        for (const [peerId, avatarId] of Object.entries(avatars)) {
                            this.remoteAvatarQueue.set(peerId, avatarId);
                            log.debug(`Received avatar ID ${avatarId} for peer ${peerId}, queued for loading`);
                            if (this.khets[avatarId] && this.khets[avatarId].gltfData) {
                                log.debug(`Avatar khet ${avatarId} already available`);
                            } else {
                                log.debug(`Requesting gltfData for avatar khet ${avatarId}`);
                                this.khetQueue.push(avatarId);
                                if (!this.currentKhetId) this.processNextKhet();
                            }
                        }
                    }
                    break;

                case "avatar":
                    const avatarId = data.value;
                    if (!avatarId || avatarId === 'viewer') {
                        const remote = this.remoteAvatars.get(peerId);
                        if (remote?.mesh) viewerState.scene.remove(remote.mesh);
                        this.remoteAvatars.delete(peerId);
                        this.remoteAvatarQueue.delete(peerId);
                        break;
                    }
                    this.remoteAvatarQueue.set(peerId, avatarId);
                    log.debug(`Received avatar ID ${avatarId} from ${peerId}`);

                    if (userIsInWorld) {
                        if (khetController.khets[avatarId] && khetController.khets[avatarId].gltfData) {
                            await this.loadRemoteAvatars(); // Load immediately from local data
                        } else if (String(avatarId).startsWith('custom:')) {
                            this.send('request-custom-avatar', avatarId, peerId);
                        } else {
                            log.error(`Khet ${avatarId} not found locally for peer ${peerId}`);
                        }
                    } else {
                        this.remoteAvatarQueue.set(peerId, avatarId);
                        log.debug(`Received avatar ID ${avatarId} from ${peerId}, queued for loading`);
                    }
                    break;

                case "custom-avatar-data":
                    if (data.value?.avatarId && data.value?.bytes) {
                        const { registerRemoteCustomAvatar } = await import('../avatars/customLoad.js');
                        const raw = data.value.bytes;
                        const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
                        registerRemoteCustomAvatar(
                            data.value.avatarId,
                            bytes,
                            data.value.name,
                        );
                        this.remoteAvatarQueue.set(peerId, data.value.avatarId);
                        if (userIsInWorld) await this.loadRemoteAvatars();
                    }
                    break;

                case "request-custom-avatar":
                    {
                        const requestedId = data.value;
                        const local = khetController.khets[requestedId];
                        if (local?.gltfData) {
                            this.send('custom-avatar-data', {
                                avatarId: requestedId,
                                name: local.name || 'Custom avatar',
                                bytes: local.gltfData,
                            }, peerId);
                        }
                    }
                    break;

                case "position":
                    if (userIsInWorld || this.connectedPeers.has(peerId) || this.networkMode) {
                        this.latestPositions.set(peerId, data.value);
                        const remoteAvatar = this.remoteAvatars.get(peerId);
                        if (remoteAvatar && remoteAvatar.mesh) {
                            const { position, quaternion } = data.value;
                            remoteAvatar.mesh.position.set(position.x, position.y, position.z);
                            remoteAvatar.mesh.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
                            //console.log(`Updated position for peer ${peerId}`);
                        } else {
                            //console.log(`Avatar mesh for peer ${peerId} not yet loaded, position stored`);
                        }
                    }
                    break;

                case "chat":
                    if (isPeerMuted(peerId)) break;
                    if (this.isHosting) {
                        for (const conn of this.connectedPeers.values()) {
                            if (conn.peer !== peerId) conn.send({ type: "chat", value: data.value });
                        }
                    }
                    chatHandler(data.value);
                    break;

                case "dm":
                    dmHandler({
                        ...(data.value || {}),
                        channel: 'dm',
                        fromPeerId: peerId,
                    });
                    break;

                case "world-lifecycle":
                    import('../world/worldRuntime.js').then(({ handleLifecyclePeerMessage }) => {
                        handleLifecyclePeerMessage(data.value);
                    }).catch(() => {});
                    break;

                case "moderation":
                    if (data.value?.action === 'kick') {
                        import('../ui/dialogs.js').then(({ showNoticeDialog }) => {
                            showNoticeDialog({
                                title: 'Removed from node',
                                message: 'A moderator removed you from this session.',
                            });
                        }).catch(() => {});
                    }
                    break;

                default:
                    log.debug(`Unknown data type from ${peerId}:`, data);
            }
        } else if (asUint8Array(data)) {
            const chunkBytes = asUint8Array(data);
            if (this.isJoined && this.expectedChunk && this.expectedChunk.khetId === this.currentKhetId) {
                const { khetId, index, totalChunks } = this.expectedChunk;
                const pending = this.pendingGltfData.get(khetId);
                if (!pending) {
                    log.error(`No pending data for ${khetId}`);
                    this.expectedChunk = null;
                    return;
                }
                if (!pending.chunks.has(index)) {
                    pending.chunks.set(index, chunkBytes);
                    pending.receivedChunks++;
                    log.debug(`Stored chunk ${index + 1}/${totalChunks} for ${khetId}, receivedChunks: ${pending.receivedChunks}`);
                    this.khetLoadingProgress += chunkBytes.length;
                    const percentage = (this.khetLoadingProgress / this.khetLoadingGoal) * 100;
                    updateDownloadBar(percentage);
                } else {
                    log.debug(`Chunk ${index + 1} for ${khetId} already received`);
                }
                this.expectedChunk = null;
                if (pending.receivedChunks === pending.totalChunks) {
                    log.debug(`All chunks received for ${khetId}, finalizing`);
                    this.finalizeGltfData(khetId);
                    this.currentKhetId = null;
                    this.processNextKhet();
                }
            } else {
                log.warn("Received Uint8Array but no expectedChunk or not joined", {
                    isJoined: this.isJoined,
                    expectedChunk: this.expectedChunk,
                    currentKhetId: this.currentKhetId
                });
            }
        }
    },

    finalizeGltfData: async function(khetId) {
        const pending = this.pendingGltfData.get(khetId);
        if (!pending || pending.receivedChunks !== pending.totalChunks) {
            log.error(`Cannot finalize ${khetId}: incomplete data`);
            const resolvers = this.gltfDataResolvers.get(khetId);
            if (resolvers) {
                resolvers.reject(new Error(`Incomplete data for ${khetId}`));
                this.gltfDataResolvers.delete(khetId);
            }
            return;
        }
        const sortedChunks = Array.from(pending.chunks.entries())
            .sort((a, b) => a[0] - b[0])
            .map(entry => entry[1]);
        const gltfData = new Uint8Array(pending.totalSize);
        let offset = 0;
        for (const chunk of sortedChunks) {
            gltfData.set(chunk, offset);
            offset += chunk.length;
        }
        try {
            const hash = await computeSHA256(gltfData);
            if (hash === pending.hash) {
                log.debug(`GLTF data for ${khetId} finalized successfully, size: ${pending.totalSize} bytes, hash: ${hash}`);
                this.khets[khetId].gltfData = gltfData;
                await saveToCache(khetId, this.khets[khetId]); // Assuming saveToCache is async
                this.pendingGltfData.delete(khetId);
                this.khetGltfDataLoaded.set(khetId, true);
                const resolvers = this.gltfDataResolvers.get(khetId);
                if (resolvers) {
                    resolvers.resolve(this.khets[khetId]);
                    this.gltfDataResolvers.delete(khetId);
                }
                this.checkAllKhetsLoaded();
            } else {
                log.error(`Hash mismatch for ${khetId}: expected ${pending.hash}, got ${hash}`);
                const retried = this.retryGltfAfterHashMismatch(khetId);
                if (!retried) {
                    const resolvers = this.gltfDataResolvers.get(khetId);
                    if (resolvers) {
                        resolvers.reject(new Error(`Hash mismatch for ${khetId}`));
                        this.gltfDataResolvers.delete(khetId);
                    }
                    showTopBarError('Downloaded world data failed the integrity check.');
                }
            }
        } catch (error) {
            log.error(`Error finalizing ${khetId}:`, error);
            const resolvers = this.gltfDataResolvers.get(khetId);
            if (resolvers) {
                resolvers.reject(error);
                this.gltfDataResolvers.delete(khetId);
            }
        }
    },

    requestMissingChunks(khetId, missingChunks) {
        const conn = this.connectedPeers.values().next().value;
        if (conn) {
            conn.send({ 
                type: "request-missing-chunks", 
                value: { khetId, missingChunks } 
            });
        }
    },

    /** Ask the host again for chunks that never arrived. Bounded so a bad transfer cannot loop. */
    recoverMissingChunks(khetId) {
        const pending = this.pendingGltfData.get(khetId);
        if (!pending || !pending.totalChunks) return false;
        pending.missingRetries = (pending.missingRetries || 0) + 1;
        if (pending.missingRetries > 3) {
            showTopBarError('TreeHouse download stalled. Try connecting again.');
            return false;
        }
        const missing = [];
        for (let index = 0; index < pending.totalChunks; index += 1) {
            if (!pending.chunks.has(index)) missing.push(index);
        }
        if (!missing.length) return false;
        this.requestMissingChunks(khetId, missing);
        return true;
    },

    retryGltfAfterHashMismatch(khetId) {
        const pending = this.pendingGltfData.get(khetId) || {};
        const retries = (pending.hashRetries || 0) + 1;
        if (retries > 2) return false;
        this.pendingGltfData.delete(khetId);
        const hostConn = this.connectedPeers.values().next().value;
        if (!hostConn) return false;
        this.pendingGltfData.set(khetId, {
            chunks: new Map(),
            totalChunks: 0,
            totalSize: 0,
            receivedChunks: 0,
            hash: null,
            hashRetries: retries,
        });
        hostConn.send({ type: 'request-gltfdata', value: khetId });
        this.currentKhetId = khetId;
        return true;
    },

    checkAllKhetsLoaded: function () {
        const allLoaded = [...this.khetGltfDataLoaded.values()].every(loaded => loaded);
        if (allLoaded && this.khetsAreLoaded) {
            log.debug("All khets including gltfData are loaded");
            updateDownloadBar(100);
            clearTopBarProgress('peer-download');
            const enterBtn = typeof document !== 'undefined' ? document.getElementById('enter-treehouse-btn') : null;
            if (enterBtn) enterBtn.disabled = false;
            setTimeout(() => {
                setDownloadContainerVisible(false);
            }, 2000);
        }
    },

    peerIdForPrincipal(principalText) {
        const needle = String(principalText || '');
        if (!needle) return null;
        for (const [peerId, principal] of this.peerPrincipals.entries()) {
            if (principal === needle) return peerId;
        }
        return this.connectedPeers.has(needle) ? needle : null;
    },

    sendDm(targetPeerId, value) {
        this.send('dm', value, targetPeerId);
    },

    kickPeer(peerId) {
        const conn = this.connectedPeers.get(peerId);
        if (conn) {
            try { conn.send({ type: 'moderation', value: { action: 'kick' } }); } catch { /* ignore */ }
            conn.close();
        }
        this.removeConnection(peerId);
    },

    send: function (type, value, targetPeerId = null) {
        const message = { type, value };
        log.debug("Sending this message:");
        log.debug(message);
        
        if (targetPeerId) {
            const conn = this.connectedPeers.get(targetPeerId);
            if (conn) conn.send(message);
        } else {
            for (const conn of this.connectedPeers.values()) {
                conn.send(message);
            }
        }
    },

    reset: function () {
        for (const conn of this.connectedPeers.values()) {
            conn.close();
        }
        this.connectedPeers.clear();
        this.remoteAvatars.clear();
        this.remoteAvatarQueue.clear();
        if (this.peerOpenTimer) {
            clearTimeout(this.peerOpenTimer);
            this.peerOpenTimer = null;
        }
        if (this.peer) this.peer.destroy();
        this.peer = null;
        this.ownID = "";            // Function to reset peer.id in localstorage to get a new one?
        this.connected = false;
        this.isHosting = false;
        this.isJoined = false;
        this.joinRejectedReason = '';
        this.nodeConfig = null;
        this.interactionStates = [];
        this.worldState = [];
        this.pendingHostId = "";
        this.requestedKhets.clear();
        this.pendingGltfData.clear();
        this.khetGltfDataLoaded.clear();
        this.gltfDataPromises.clear();
        this.gltfDataResolvers.clear(); // Clear resolvers to prevent memory leaks
        this.khetQueue = [];
        this.currentKhetId = null;
        clearTopBarProgress('peer-download');
        this.openPeer();
    },

    async loadRemoteAvatars() {
        for (const [peerId, avatarId] of this.remoteAvatarQueue) {
            if (!avatarId || avatarId === 'viewer') continue;
            const khetData = khetController.khets[avatarId];
            if (khetData && khetData.gltfData) {
                const mesh = await loadKhetMeshOnly(avatarId, viewerState.scene);
                if (mesh) {
                    this.remoteAvatars.set(peerId, { avatarId, mesh });
                    log.debug(`Loaded remote avatar ${avatarId} for peer ${peerId}`);
                    const latest = this.latestPositions.get(peerId);
                    if (latest) {
                        mesh.position.set(latest.position.x, latest.position.y, latest.position.z);
                        mesh.quaternion.set(latest.quaternion.x, latest.quaternion.y, latest.quaternion.z, latest.quaternion.w);
                        log.debug(`Applied stored position for peer ${peerId}`);
                    }
                }
            } else {
                log.error(`Khet ${avatarId} not found or no gltfData for peer ${peerId}`);
            }
        }
        this.remoteAvatarQueue.clear();
    }
};