/**
 * PeerJS broker setup, invite dialing, and canister nearby-player signaling.
 * Nearby players are IC principals; this module advertises PeerJS IDs so guests can connect.
 */
import Peer from 'peerjs';
import { nodeSettings } from '../../runtime/nodeState.js';
import { getUserNodeActor } from '../../nodes/nodeManager.js';
import { user } from '../../runtime/userState.js';
import { createLogger } from '../../utils/logger.js';
import {
    PEER_ID_UNAVAILABLE,
    PEER_ID_WAITING,
    setPeerIdDisplay,
} from '../peerDisplay.js';
import { shouldAnnouncePeer, tabIsVisible } from '../../nodes/cycleGuards.js';
import { localPeerOptions } from '../localDevOverrides.js';
import { showTopBarError } from '../../ui/topBarStatus.js';
import { loadTreehouseScreens } from '../../storage/treehouseStore.js';
import { clearPeerDownloadProgress } from './progress.js';
import { connectPeer } from './peerConnect.js';

const log = createLogger('peermesh');

export const signalingMethods = {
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
        if (!this.peer || this.peer.destroyed) return;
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
                    this.rememberPeerPrincipal(peerId, parsed.principal);
                }
                if (peerId === this.ownID || this.connectedPeers.has(peerId)) continue;
                const conn = connectPeer(this.peer, peerId);
                if (!conn) continue;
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
        clearPeerDownloadProgress();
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
            import('../../treehouse/treehouseHostAd.js').then(({ advertiseTreehouseHost }) => advertiseTreehouseHost()).catch(() => {});
        });
        this.peer.on('error', (err) => {
            log.warn('PeerJS error:', err);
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
};
