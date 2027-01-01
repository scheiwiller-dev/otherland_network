import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
    SPATIAL_AUDIO_DEFAULTS,
    SpatialAudioManager,
    applySpatialAudioConfig,
} from './spatialAudio.js';

function fakeStream() {
    const track = { enabled: true, stop: vi.fn(), kind: 'audio' };
    return {
        track,
        getTracks: () => [track],
        getAudioTracks: () => [track],
    };
}

function fakeListener() {
    return {
        context: { state: 'running', resume: vi.fn(async () => {}) },
    };
}

function fakeSound() {
    const sound = new THREE.Object3D();
    sound.refDistance = null;
    sound.maxDistance = null;
    sound.rolloffFactor = null;
    sound.distanceModel = null;
    sound.setRefDistance = (value) => { sound.refDistance = value; return sound; };
    sound.setMaxDistance = (value) => { sound.maxDistance = value; return sound; };
    sound.setRolloffFactor = (value) => { sound.rolloffFactor = value; return sound; };
    sound.setDistanceModel = (value) => { sound.distanceModel = value; return sound; };
    sound.setMediaStreamSource = vi.fn();
    sound.disconnect = vi.fn();
    sound.stop = vi.fn();
    return sound;
}

describe('spatial audio', () => {
    it('exposes inverse-distance attenuation defaults', () => {
        expect(SPATIAL_AUDIO_DEFAULTS).toEqual({
            refDistance: 2,
            maxDistance: 25,
            rolloffFactor: 1.2,
            distanceModel: 'inverse',
        });
        const sound = applySpatialAudioConfig(fakeSound());
        expect(sound.refDistance).toBe(2);
        expect(sound.maxDistance).toBe(25);
        expect(sound.rolloffFactor).toBe(1.2);
        expect(sound.distanceModel).toBe('inverse');
    });

    it('toggles mute without dropping the captured stream', async () => {
        const stream = fakeStream();
        const manager = new SpatialAudioManager({
            getCamera: () => new THREE.Object3D(),
            getUserMedia: async () => stream,
            audioContextAvailable: () => true,
            createListener: fakeListener,
            createPositionalAudio: fakeSound,
            notify: vi.fn(),
        });

        await manager.enableMic();
        expect(manager.micEnabled).toBe(true);
        expect(manager.muted).toBe(false);

        manager.setMuted(true);
        expect(manager.muted).toBe(true);
        expect(stream.track.enabled).toBe(false);
        expect(manager.localStream).toBe(stream);

        manager.setMuted(false);
        expect(manager.muted).toBe(false);
        expect(stream.track.enabled).toBe(true);
    });

    it('handles missing AudioContext and getUserMedia without throwing', async () => {
        const notify = vi.fn();
        const manager = new SpatialAudioManager({
            getCamera: () => new THREE.Object3D(),
            getUserMedia: null,
            audioContextAvailable: () => false,
            notify,
        });

        expect(await manager.ensureListener()).toBeNull();
        const result = await manager.enableMic();
        expect(result.ok).toBe(false);
        expect(result.reason).toBe('unavailable');
        expect(notify).toHaveBeenCalled();
        expect(manager.micEnabled).toBe(false);
    });

    it('reports permission denial through an in-app notice', async () => {
        const notify = vi.fn();
        const manager = new SpatialAudioManager({
            getCamera: () => new THREE.Object3D(),
            getUserMedia: async () => {
                const error = new Error('denied');
                error.name = 'NotAllowedError';
                throw error;
            },
            audioContextAvailable: () => true,
            createListener: fakeListener,
            notify,
        });

        const result = await manager.enableMic();
        expect(result).toMatchObject({ ok: false, reason: 'denied' });
        expect(notify.mock.calls[0][0].title).toMatch(/permission denied/i);
    });

    it('attaches positional audio to a peer avatar and cleans up on detach', async () => {
        const avatar = new THREE.Object3D();
        const stream = fakeStream();
        const sounds = [];
        const manager = new SpatialAudioManager({
            getCamera: () => new THREE.Object3D(),
            getUserMedia: async () => fakeStream(),
            audioContextAvailable: () => true,
            createListener: fakeListener,
            createPositionalAudio: () => {
                const sound = fakeSound();
                sounds.push(sound);
                return sound;
            },
        });

        await manager.ensureListener();
        const entry = manager.attachPeerStream('peer-a', stream, avatar);
        expect(entry.sound.refDistance).toBe(2);
        expect(entry.sound.distanceModel).toBe('inverse');
        expect(avatar.children).toContain(entry.sound);
        expect(manager.peers.size).toBe(1);

        manager.detachPeer('peer-a');
        expect(manager.peers.size).toBe(0);
        expect(avatar.children).not.toContain(entry.sound);
        expect(sounds[0].disconnect).toHaveBeenCalled();

        manager.attachPeerStream('peer-b', stream, avatar);
        manager.dispose();
        expect(manager.peers.size).toBe(0);
        expect(manager.micEnabled).toBe(false);
        expect(manager.listener).toBeNull();
    });
});
