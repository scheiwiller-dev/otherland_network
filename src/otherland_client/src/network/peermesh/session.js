/**
 * Peer session helpers: send/reset, moderation, and remote avatar mesh loading.
 */
import { viewerState } from '../../runtime/sceneContext.js';
import { khetController } from '../../khet/controller.js';
import { loadKhetMeshOnly } from '../../khet/load.js';
import { createLogger } from '../../utils/logger.js';
import { clearPeerDownloadProgress } from './progress.js';

const log = createLogger('peermesh');

export const sessionMethods = {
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
        clearPeerDownloadProgress();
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
