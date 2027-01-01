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

    identityForPeer(peerId) {
        const id = String(peerId || '');
        if (!id) return '';
        return this.peerPrincipals.get(id) || id;
    },

    rememberPeerPrincipal(peerId, principal, label = '') {
        const id = String(peerId || '');
        const principalText = String(principal || '');
        if (!id || !principalText) return;
        this.peerPrincipals.set(id, principalText);
        this.peerLabels.set(id, label || principalText);
        if (id !== principalText && this.latestPositions.has(principalText) && !this.latestPositions.has(id)) {
            this.latestPositions.set(id, this.latestPositions.get(principalText));
        }
        if (id !== principalText) this.latestPositions.delete(principalText);
        if (id !== principalText && this.remoteAvatars.has(principalText) && !this.remoteAvatars.has(id)) {
            this.remoteAvatars.set(id, this.remoteAvatars.get(principalText));
            this.remoteAvatars.delete(principalText);
        }
    },

    dropPeerPresence(peerId) {
        const id = String(peerId || '');
        if (!id) return;
        const identity = this.identityForPeer(id);
        this.latestPositions.delete(id);
        this.peerLabels.delete(id);
        this.remoteAvatarQueue.delete(id);
        const remote = this.remoteAvatars.get(id);
        if (remote?.mesh && viewerState.scene) viewerState.scene.remove(remote.mesh);
        this.remoteAvatars.delete(id);
        const stillMapped = [...this.peerPrincipals.entries()].some(([otherId, principal]) => (
            otherId !== id && principal === identity
        ));
        this.peerPrincipals.delete(id);
        if (identity && identity !== id && !stillMapped) {
            this.latestPositions.delete(identity);
            this.peerLabels.delete(identity);
            this.remoteAvatars.delete(identity);
        }
    },

    /**
     * Drop peers that are no longer in the node session, even if WebRTC never closed.
     * `presentPrincipals` is the live remote player list from the canister.
     */
    reconcileSessionPlayers(presentPrincipals = []) {
        const active = new Set((presentPrincipals || []).map((value) => String(value || '')).filter(Boolean));
        this.sessionPrincipals = active;
        const knownIds = new Set([
            ...this.latestPositions.keys(),
            ...this.connectedPeers.keys(),
            ...this.remoteAvatars.keys(),
            ...this.peerPrincipals.keys(),
            ...this.peerLabels.keys(),
        ]);
        for (const id of knownIds) {
            const identity = this.identityForPeer(id);
            if (active.has(identity) || active.has(id)) continue;
            if (this.connectedPeers.has(id)) {
                const conn = this.connectedPeers.get(id);
                try { conn?.close?.(); } catch { /* already closed */ }
                this.removeConnection(id, conn);
            }
            this.dropPeerPresence(id);
        }
        for (const principal of active) {
            const peerId = this.peerIdForPrincipal(principal);
            if (peerId && peerId !== principal) this.rememberPeerPrincipal(peerId, principal);
        }
        return active;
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
        this.latestPositions.clear();
        this.peerPrincipals.clear();
        this.peerLabels.clear();
        this.sessionPrincipals = null;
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
