/** Compact avatar look: presets, colors, and custom model metadata. */

export const AVATAR_PRESETS = [
    { id: 'traveler', name: 'Traveler', silhouette: 'capsule' },
    { id: 'builder', name: 'Builder', silhouette: 'block' },
    { id: 'orb', name: 'Orb', silhouette: 'sphere' },
    { id: 'cloak', name: 'Cloak', silhouette: 'cone' },
];

export const STANDARD_AVATAR_HEIGHT = 1.7;
const STORAGE_KEY = 'avatarAppearance';

function hex(value, fallback) {
    const text = String(value || '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(text) ? text.toLowerCase() : fallback;
}

export function normalizeAppearance(input = {}) {
    const preset = AVATAR_PRESETS.some((item) => item.id === input.preset) ? input.preset : 'traveler';
    return {
        preset,
        primary: hex(input.primary, '#3ee0c5'),
        secondary: hex(input.secondary, '#1b2830'),
        accent: hex(input.accent, '#ffd27a'),
        nametag: input.nametag !== false,
        displayName: String(input.displayName || '').slice(0, 32),
        customKind: input.customKind === 'vrm' || input.customKind === 'glb' ? input.customKind : null,
        customName: String(input.customName || '').slice(0, 80),
    };
}

export function loadAppearance(storage = globalThis.localStorage) {
    if (!storage?.getItem) return normalizeAppearance();
    try {
        return normalizeAppearance(JSON.parse(storage.getItem(STORAGE_KEY) || '{}'));
    } catch {
        return normalizeAppearance();
    }
}

export function saveAppearance(appearance, storage = globalThis.localStorage) {
    const next = normalizeAppearance(appearance);
    storage?.setItem?.(STORAGE_KEY, JSON.stringify(next));
    return next;
}

export function appearancePayload(appearance) {
    const look = normalizeAppearance(appearance);
    return {
        preset: look.preset,
        primary: look.primary,
        secondary: look.secondary,
        accent: look.accent,
        nametag: look.nametag,
        displayName: look.displayName,
        customKind: look.customKind,
        customName: look.customName,
    };
}

export function heightScale(measuredHeight, target = STANDARD_AVATAR_HEIGHT) {
    const height = Number(measuredHeight);
    if (!Number.isFinite(height) || height <= 0.05) return 1;
    return target / height;
}

export function validateAvatarBytes(bytes, filename = '') {
    const name = String(filename || '').toLowerCase();
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    const isGlb = data.length >= 12
        && data[0] === 0x67 && data[1] === 0x6c && data[2] === 0x54 && data[3] === 0x46;
    if (name.endsWith('.vrm')) {
        return isGlb ? { ok: true, kind: 'vrm' } : { ok: false, error: 'VRM files must be a valid GLB container.' };
    }
    if (name.endsWith('.glb') || isGlb) {
        return isGlb ? { ok: true, kind: 'glb' } : { ok: false, error: 'This file is not a valid GLB.' };
    }
    return { ok: false, error: 'Choose a .glb or .vrm avatar.' };
}

export function nameTagOpacity(distance, range = 28) {
    const d = Math.max(0, Number(distance) || 0);
    if (d >= range) return 0;
    return Math.max(0.25, 1 - d / range);
}
