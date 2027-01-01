/**
 * Spatial WebRTC voice: lazy AudioListener, mic capture, and per-peer PositionalAudio.
 * PeerJS data/position sync stays outside this module.
 */
import * as THREE from 'three';
import { viewerState } from './sceneContext.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('runtime/spatialAudio');

export const SPATIAL_AUDIO_DEFAULTS = Object.freeze({
    refDistance: 2,
    maxDistance: 25,
    rolloffFactor: 1.2,
    distanceModel: 'inverse',
});

function defaultGetUserMedia() {
    const media = globalThis.navigator?.mediaDevices;
    if (!media || typeof media.getUserMedia !== 'function') return null;
    return (constraints) => media.getUserMedia(constraints);
}

function defaultAudioContextAvailable() {
    return typeof globalThis.AudioContext === 'function'
        || typeof globalThis.webkitAudioContext === 'function'
        || Boolean(THREE.AudioContext?.getContext);
}

function stopStream(stream) {
    if (!stream || typeof stream.getTracks !== 'function') return;
    for (const track of stream.getTracks()) {
        try { track.stop(); } catch { /* already stopped */ }
    }
}

function setStreamMuted(stream, muted) {
    if (!stream || typeof stream.getAudioTracks !== 'function') return;
    for (const track of stream.getAudioTracks()) {
        track.enabled = !muted;
    }
}

/**
 * Apply spatial audio config.
 * @param {*} sound
 * @param {object} config
 * @returns {*}
 */
export function applySpatialAudioConfig(sound, config = SPATIAL_AUDIO_DEFAULTS) {
    if (!sound) return sound;
    sound.setRefDistance?.(config.refDistance);
    sound.setMaxDistance?.(config.maxDistance);
    sound.setRolloffFactor?.(config.rolloffFactor);
    sound.setDistanceModel?.(config.distanceModel);
    return sound;
}

/**
 * Spatial Audio Manager helper.
 */
export class SpatialAudioManager {
    constructor({
        getCamera = () => viewerState.camera,
        getUserMedia = defaultGetUserMedia(),
        audioContextAvailable = defaultAudioContextAvailable,
        createListener = () => new THREE.AudioListener(),
        createPositionalAudio = (listener) => new THREE.PositionalAudio(listener),
        notify = null,
        config = SPATIAL_AUDIO_DEFAULTS,
    } = {}) {
        this.getCamera = getCamera;
        this.getUserMedia = getUserMedia;
        this.audioContextAvailable = audioContextAvailable;
        this.createListener = createListener;
        this.createPositionalAudio = createPositionalAudio;
        this.notify = notify;
        this.config = { ...SPATIAL_AUDIO_DEFAULTS, ...config };
        this.listener = null;
        this.localStream = null;
        this.micEnabled = false;
        this.muted = false;
        this.voiceAvailable = false;
        this.peers = new Map();
        this.pendingStreams = new Map();
    }

    snapshot() {
        return {
            micEnabled: this.micEnabled,
            muted: this.muted,
            voiceAvailable: this.voiceAvailable,
            peerCount: this.peers.size,
            listenerAttached: Boolean(this.listener),
        };
    }

    async notifyUser(title, message) {
        if (typeof this.notify === 'function') {
            await this.notify({ title, message });
            return;
        }
        try {
            const { showNoticeDialog } = await import('../ui/dialogs.js');
            await showNoticeDialog({ title, message });
        } catch (error) {
            log.warn('Voice notice failed:', error);
        }
    }

    async ensureListener() {
        if (this.listener) {
            await this.resumeContext();
            return this.listener;
        }
        if (!this.audioContextAvailable()) {
            this.voiceAvailable = false;
            return null;
        }
        const camera = this.getCamera?.();
        if (!camera) return null;
        try {
            this.listener = this.createListener();
            if (this.listener && camera.add) camera.add(this.listener);
            this.voiceAvailable = true;
            await this.resumeContext();
            return this.listener;
        } catch (error) {
            log.warn('AudioListener unavailable:', error);
            this.listener = null;
            this.voiceAvailable = false;
            return null;
        }
    }

    async resumeContext() {
        const context = this.listener?.context;
        if (context && context.state === 'suspended' && typeof context.resume === 'function') {
            try {
                await context.resume();
            } catch (error) {
                log.warn('AudioContext resume failed:', error);
            }
        }
    }

    async enableMic() {
        await this.ensureListener();
        if (typeof this.getUserMedia !== 'function') {
            this.micEnabled = false;
            await this.notifyUser(
                'Microphone unavailable',
                'This browser cannot capture microphone audio for spatial voice.',
            );
            return { ok: false, reason: 'unavailable' };
        }
        try {
            const stream = await this.getUserMedia({ audio: true });
            this.localStream = stream;
            this.micEnabled = true;
            this.muted = false;
            setStreamMuted(stream, false);
            this.voiceAvailable = true;
            return { ok: true, stream };
        } catch (error) {
            this.micEnabled = false;
            const denied = error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError';
            await this.notifyUser(
                denied ? 'Microphone permission denied' : 'Microphone unavailable',
                denied
                    ? 'Spatial voice needs microphone access. You can enable it later from the radar mute pill or Settings.'
                    : 'Microphone capture failed, so spatial voice stays off.',
            );
            return { ok: false, reason: denied ? 'denied' : 'unavailable', error };
        }
    }

    disableMic() {
        stopStream(this.localStream);
        this.localStream = null;
        this.micEnabled = false;
        this.muted = false;
        return this.snapshot();
    }

    setMuted(muted) {
        this.muted = Boolean(muted);
        setStreamMuted(this.localStream, this.muted);
        return this.snapshot();
    }

    toggleMute() {
        return this.setMuted(!this.muted);
    }

    attachPeerStream(peerId, stream, avatarObject = null) {
        if (!peerId || !stream) return null;
        this.pendingStreams.set(peerId, stream);
        if (!avatarObject) return this.peers.get(peerId) || null;
        return this.bindPeerAudio(peerId, stream, avatarObject);
    }

    bindPeerAudio(peerId, stream, avatarObject) {
        this.detachPeer(peerId, { keepPending: true });
        if (!this.listener) {
            this.pendingStreams.set(peerId, stream);
            return null;
        }
        try {
            const sound = this.createPositionalAudio(this.listener);
            applySpatialAudioConfig(sound, this.config);
            if (typeof sound.setMediaStreamSource === 'function') {
                sound.setMediaStreamSource(stream);
            }
            avatarObject.add?.(sound);
            const entry = { peerId, stream, sound, avatarObject };
            this.peers.set(peerId, entry);
            this.pendingStreams.set(peerId, stream);
            return entry;
        } catch (error) {
            log.warn(`Failed to attach spatial voice for ${peerId}:`, error);
            return null;
        }
    }

    syncPeerAvatar(peerId, avatarObject) {
        const stream = this.pendingStreams.get(peerId) || this.peers.get(peerId)?.stream;
        if (!stream || !avatarObject) return null;
        const current = this.peers.get(peerId);
        if (current?.avatarObject === avatarObject && current.sound) return current;
        return this.bindPeerAudio(peerId, stream, avatarObject);
    }

    detachPeer(peerId, { keepPending = false } = {}) {
        const entry = this.peers.get(peerId);
        if (entry) {
            try { entry.sound?.stop?.(); } catch { /* not playing */ }
            try { entry.sound?.disconnect?.(); } catch { /* already disconnected */ }
            entry.avatarObject?.remove?.(entry.sound);
            this.peers.delete(peerId);
        }
        if (!keepPending) this.pendingStreams.delete(peerId);
        return Boolean(entry);
    }

    detachAll() {
        for (const peerId of [...this.peers.keys()]) this.detachPeer(peerId);
        this.pendingStreams.clear();
    }

    dispose() {
        this.detachAll();
        this.disableMic();
        const camera = this.getCamera?.();
        if (this.listener && camera?.remove) camera.remove(this.listener);
        this.listener = null;
    }
}

export const spatialAudio = new SpatialAudioManager();
