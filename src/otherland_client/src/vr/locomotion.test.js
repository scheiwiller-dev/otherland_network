import { describe, expect, it } from 'vitest';
import {
    computeSmoothMove,
    computeTurnYawDelta,
    loadLocomotionSettings,
    LOCOMOTION_STORAGE_KEY,
    saveLocomotionSettings,
    setTeleportEnabled,
    setTurnMode,
    shouldUseTeleport,
} from './locomotion.js';

function memoryStorage(initial = {}) {
    const data = { ...initial };
    return {
        getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
        setItem(key, value) { data[key] = String(value); },
    };
}

describe('VR locomotion comfort', () => {
    it('defaults to snap turn, 30 degrees, and teleport disabled', () => {
        const settings = loadLocomotionSettings(memoryStorage());
        expect(settings.turnMode).toBe('snap');
        expect(settings.snapTurnDegrees).toBe(30);
        expect(settings.teleportEnabled).toBe(false);
    });

    it('persists smooth-turn and teleport toggles in localStorage', () => {
        const storage = memoryStorage();
        setTurnMode('smooth', storage);
        setTeleportEnabled(true, storage);
        const loaded = loadLocomotionSettings(storage);
        expect(loaded.turnMode).toBe('smooth');
        expect(loaded.teleportEnabled).toBe(true);
        expect(JSON.parse(storage.getItem(LOCOMOTION_STORAGE_KEY)).turnMode).toBe('smooth');
        saveLocomotionSettings({ turnMode: 'snap', teleportEnabled: false }, storage);
        expect(loadLocomotionSettings(storage).teleportEnabled).toBe(false);
    });

    it('moves forward along head/controller facing when the stick is pushed up', () => {
        const delta = computeSmoothMove({
            move: { x: 0, y: -1 },
            forward: { x: 0, z: -1 },
            delta: 0.5,
            speed: 2,
        });
        expect(delta.x).toBeCloseTo(0);
        expect(delta.z).toBeCloseTo(-1);
    });

    it('snaps 30 degrees by default and uses analog yaw for smooth turn', () => {
        expect(computeTurnYawDelta({ turn: { snapDir: 1 }, turnMode: 'snap' })).toBeCloseTo(-Math.PI / 6);
        expect(computeTurnYawDelta({
            turn: { x: 1, snapDir: 0 },
            turnMode: 'smooth',
            delta: 1,
            smoothTurnSpeed: Math.PI / 2,
        })).toBeCloseTo(-Math.PI / 2);
    });

    it('does not treat left trigger as teleport unless teleport mode is enabled', () => {
        const actions = { select: { left: { pressed: true, justPressed: true } } };
        expect(shouldUseTeleport({ teleportEnabled: false }, actions)).toBe(false);
        expect(shouldUseTeleport({ teleportEnabled: true }, actions)).toBe(true);
    });
});
