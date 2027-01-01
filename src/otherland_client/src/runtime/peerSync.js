/**
 * Voice-only PeerJS media bridge. Existing data connections and position sync
 * stay in peermesh.js and are not rewritten here.
 */
import { online } from '../network/peermesh.js';
import { spatialAudio } from './spatialAudio.js';
import { nodeSettings } from './nodeState.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('runtime/peerSync');

export const peerSync = {
    boundPeer: null,
    calls: new Map(),
    incoming: new Map(),

    bind(peer = online.peer) {
        if (!peer || peer === this.boundPeer) return;
        this.unbind();
        this.boundPeer = peer;
        peer.on('call', (call) => this.handleIncomingCall(call));
    },

    unbind() {
        for (const call of this.calls.values()) {
            try { call.close(); } catch { /* already closed */ }
        }
        for (const call of this.incoming.values()) {
            try { call.close(); } catch { /* already closed */ }
        }
        this.calls.clear();
        this.incoming.clear();
        this.boundPeer = null;
        spatialAudio.detachAll();
    },

    localStream() {
        return spatialAudio.micEnabled && !spatialAudio.muted ? spatialAudio.localStream : spatialAudio.localStream;
    },

    handleIncomingCall(call) {
        if (!call?.peer) return;
        const peerId = call.peer;
        this.incoming.set(peerId, call);
        try {
            const stream = spatialAudio.localStream || undefined;
            if (stream) call.answer(stream);
            else call.answer();
        } catch (error) {
            log.warn('Failed to answer voice call:', error);
        }
        call.on('stream', (remoteStream) => {
            spatialAudio.attachPeerStream(peerId, remoteStream, online.remoteAvatars.get(peerId)?.mesh || null);
        });
        call.on('close', () => {
            this.incoming.delete(peerId);
            if (!this.calls.has(peerId)) spatialAudio.detachPeer(peerId);
        });
        call.on('error', (error) => log.warn('Voice call error:', error));
    },

    startCall(peerId) {
        if (!this.boundPeer || !peerId || this.calls.has(peerId) || this.incoming.has(peerId)) return;
        if (!spatialAudio.micEnabled || !spatialAudio.localStream) return;
        if (nodeSettings.canInteract === false) return;
        try {
            const call = this.boundPeer.call(peerId, spatialAudio.localStream);
            if (!call) return;
            this.calls.set(peerId, call);
            call.on('stream', (remoteStream) => {
                spatialAudio.attachPeerStream(peerId, remoteStream, online.remoteAvatars.get(peerId)?.mesh || null);
            });
            call.on('close', () => {
                this.calls.delete(peerId);
                if (!this.incoming.has(peerId)) spatialAudio.detachPeer(peerId);
            });
        } catch (error) {
            log.warn(`Failed to start voice call to ${peerId}:`, error);
        }
    },

    hangupMissingPeers() {
        const live = online.connectedPeers;
        for (const peerId of [...this.calls.keys()]) {
            if (!live.has(peerId)) {
                try { this.calls.get(peerId)?.close(); } catch { /* ignore */ }
                this.calls.delete(peerId);
                spatialAudio.detachPeer(peerId);
            }
        }
        for (const peerId of [...this.incoming.keys()]) {
            if (!live.has(peerId)) {
                try { this.incoming.get(peerId)?.close(); } catch { /* ignore */ }
                this.incoming.delete(peerId);
                spatialAudio.detachPeer(peerId);
            }
        }
        for (const peerId of [...spatialAudio.peers.keys()]) {
            if (!live.has(peerId)) spatialAudio.detachPeer(peerId);
        }
    },

    syncAvatars() {
        for (const [peerId, remote] of online.remoteAvatars.entries()) {
            if (remote?.mesh) spatialAudio.syncPeerAvatar(peerId, remote.mesh);
        }
    },

    async enableVoice() {
        const result = await spatialAudio.enableMic();
        if (result.ok) this.tick();
        return result;
    },

    disableVoice() {
        spatialAudio.disableMic();
        for (const call of this.calls.values()) {
            try { call.close(); } catch { /* ignore */ }
        }
        this.calls.clear();
    },

    tick() {
        if (online.peer && online.peer !== this.boundPeer) this.bind(online.peer);
        if (!online.peer && this.boundPeer) this.unbind();
        this.hangupMissingPeers();
        if (spatialAudio.micEnabled) {
            for (const peerId of online.connectedPeers.keys()) this.startCall(peerId);
        }
        this.syncAvatars();
    },

    onWorldReload() {
        spatialAudio.detachAll();
        this.syncAvatars();
    },
};
