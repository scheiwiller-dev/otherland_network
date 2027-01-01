/**
 * VR locomotion comfort (#16): smooth stick move, snap/smooth turn,
 * optional teleport (off by default while smooth locomotion is active).
 */

export const LOCOMOTION_STORAGE_KEY = 'otherland.vr.locomotion';
export const DEFAULT_SNAP_TURN_DEGREES = 30;
export const DEFAULT_MOVE_SPEED = 2.0;
export const DEFAULT_SMOOTH_TURN_SPEED = Math.PI * 0.75;

export const DEFAULT_LOCOMOTION_SETTINGS = Object.freeze({
    turnMode: 'snap',
    snapTurnDegrees: DEFAULT_SNAP_TURN_DEGREES,
    teleportEnabled: false,
    moveSpeed: DEFAULT_MOVE_SPEED,
    smoothTurnSpeed: DEFAULT_SMOOTH_TURN_SPEED,
    orientation: 'head',
});

function clampSnapDegrees(value) {
    const degrees = Number(value);
    if (!Number.isFinite(degrees)) return DEFAULT_SNAP_TURN_DEGREES;
    return Math.min(90, Math.max(15, degrees));
}

export function normalizeLocomotionSettings(raw = {}) {
    const turnMode = raw.turnMode === 'smooth' ? 'smooth' : 'snap';
    const orientation = raw.orientation === 'controller' ? 'controller' : 'head';
    return {
        turnMode,
        snapTurnDegrees: clampSnapDegrees(raw.snapTurnDegrees ?? DEFAULT_SNAP_TURN_DEGREES),
        teleportEnabled: Boolean(raw.teleportEnabled),
        moveSpeed: Number.isFinite(Number(raw.moveSpeed)) ? Number(raw.moveSpeed) : DEFAULT_MOVE_SPEED,
        smoothTurnSpeed: Number.isFinite(Number(raw.smoothTurnSpeed))
            ? Number(raw.smoothTurnSpeed)
            : DEFAULT_SMOOTH_TURN_SPEED,
        orientation,
    };
}

function resolveStorage(storage) {
    if (storage) return storage;
    try {
        return globalThis.localStorage;
    } catch {
        return null;
    }
}

export function loadLocomotionSettings(storage) {
    const store = resolveStorage(storage);
    if (!store || typeof store.getItem !== 'function') {
        return { ...DEFAULT_LOCOMOTION_SETTINGS };
    }
    try {
        const raw = store.getItem(LOCOMOTION_STORAGE_KEY);
        if (!raw) return { ...DEFAULT_LOCOMOTION_SETTINGS };
        return normalizeLocomotionSettings(JSON.parse(raw));
    } catch {
        return { ...DEFAULT_LOCOMOTION_SETTINGS };
    }
}

export function saveLocomotionSettings(settings, storage) {
    const normalized = normalizeLocomotionSettings(settings);
    const store = resolveStorage(storage);
    if (store && typeof store.setItem === 'function') {
        store.setItem(LOCOMOTION_STORAGE_KEY, JSON.stringify(normalized));
    }
    return normalized;
}

export function setTurnMode(turnMode, storage) {
    const current = loadLocomotionSettings(storage);
    return saveLocomotionSettings({ ...current, turnMode }, storage);
}

export function setTeleportEnabled(enabled, storage) {
    const current = loadLocomotionSettings(storage);
    return saveLocomotionSettings({ ...current, teleportEnabled: Boolean(enabled) }, storage);
}

/**
 * Convert a stick vector into a world XZ displacement.
 * WebXR Y axis is -1 at the top of the stick/touchpad, so forward uses -move.y.
 */
export function computeSmoothMove({ move, forward, delta = 1 / 60, speed = DEFAULT_MOVE_SPEED } = {}) {
    const x = move?.x || 0;
    const y = move?.y || 0;
    const magnitude = Math.hypot(x, y);
    if (magnitude === 0) {
        return { x: 0, y: 0, z: 0 };
    }

    let fx = forward?.x || 0;
    let fz = forward?.z || 0;
    const forwardLength = Math.hypot(fx, fz);
    if (forwardLength < 1e-6) {
        fx = 0;
        fz = -1;
    } else {
        fx /= forwardLength;
        fz /= forwardLength;
    }

    const rx = -fz;
    const rz = fx;
    const dirX = fx * (-y) + rx * x;
    const dirZ = fz * (-y) + rz * x;
    const dirLength = Math.hypot(dirX, dirZ) || 1;
    const distance = speed * delta * Math.min(1, magnitude);

    return {
        x: (dirX / dirLength) * distance,
        y: 0,
        z: (dirZ / dirLength) * distance,
    };
}

export function computeTurnYawDelta({
    turn,
    turnMode = 'snap',
    delta = 1 / 60,
    snapTurnDegrees = DEFAULT_SNAP_TURN_DEGREES,
    smoothTurnSpeed = DEFAULT_SMOOTH_TURN_SPEED,
} = {}) {
    if (turnMode === 'smooth') {
        const x = turn?.x || 0;
        if (x === 0) return 0;
        // Stick right turns the rig clockwise (negative yaw in Three.js).
        return -x * smoothTurnSpeed * delta;
    }
    const snapDir = turn?.snapDir || 0;
    if (!snapDir) return 0;
    return -snapDir * clampSnapDegrees(snapTurnDegrees) * (Math.PI / 180);
}

export function shouldUseTeleport(settings, actions) {
    if (!settings?.teleportEnabled) return false;
    return Boolean(actions?.select?.left?.pressed || actions?.select?.left?.justPressed);
}
