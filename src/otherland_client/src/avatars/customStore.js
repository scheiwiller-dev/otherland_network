/** Local custom avatar catalogue. Works for signed-in users and Guests. */

import { sanitizeAvatarName } from './standardList.js';

export const CUSTOM_AVATARS_KEY = 'userCustomAvatars';
export const MAX_CUSTOM_AVATARS = 16;

export function emptyCustomAvatarState() {
    return { avatars: [], defaultId: null };
}

export function normalizeCustomAvatar(input = {}, index = 0) {
    const source = input && typeof input === 'object' ? input : {};
    const libraryId = String(source.libraryId || '').trim();
    const id = String(source.id || libraryId || '').trim();
    if (!id || !libraryId) return null;
    return {
        id,
        libraryId,
        name: sanitizeAvatarName(source.name, `Custom ${index + 1}`),
        hash: String(source.hash || '').trim(),
    };
}

export function normalizeCustomAvatarState(input = {}) {
    const source = input && typeof input === 'object' ? input : {};
    const rows = Array.isArray(source.avatars) ? source.avatars : (Array.isArray(source) ? source : []);
    const seen = new Set();
    const avatars = [];
    for (const row of rows) {
        const entry = normalizeCustomAvatar(row, avatars.length);
        if (!entry || seen.has(entry.id) || seen.has(entry.libraryId)) continue;
        seen.add(entry.id);
        seen.add(entry.libraryId);
        avatars.push(entry);
        if (avatars.length >= MAX_CUSTOM_AVATARS) break;
    }
    const defaultId = avatars.some((item) => item.id === source.defaultId) ? source.defaultId : (avatars[0]?.id || null);
    return { avatars, defaultId };
}

export function loadCustomAvatars(storage = globalThis.localStorage) {
    if (!storage?.getItem) return emptyCustomAvatarState();
    try {
        return normalizeCustomAvatarState(JSON.parse(storage.getItem(CUSTOM_AVATARS_KEY) || '{}'));
    } catch {
        return emptyCustomAvatarState();
    }
}

export function saveCustomAvatars(state, storage = globalThis.localStorage) {
    const next = normalizeCustomAvatarState(state);
    storage?.setItem?.(CUSTOM_AVATARS_KEY, JSON.stringify(next));
    return next;
}

export function addCustomAvatar(state, entry) {
    const current = normalizeCustomAvatarState(state);
    const next = normalizeCustomAvatar(entry, current.avatars.length);
    if (!next) return { ok: false, error: 'Choose a Library avatar.', state: current };
    if (current.avatars.some((item) => item.libraryId === next.libraryId || item.id === next.id)) {
        return { ok: false, error: 'That avatar is already in your Profile.', state: current };
    }
    if (current.avatars.length >= MAX_CUSTOM_AVATARS) {
        return { ok: false, error: `You can keep up to ${MAX_CUSTOM_AVATARS} custom avatars.`, state: current };
    }
    const avatars = [...current.avatars, next];
    return {
        ok: true,
        state: { avatars, defaultId: current.defaultId || next.id },
    };
}

export function removeCustomAvatar(state, avatarId) {
    const current = normalizeCustomAvatarState(state);
    const id = String(avatarId || '').trim();
    const avatars = current.avatars.filter((item) => item.id !== id);
    const defaultId = current.defaultId === id ? (avatars[0]?.id || null) : current.defaultId;
    return { ok: true, state: { avatars, defaultId } };
}

export function setDefaultCustomAvatar(state, avatarId) {
    const current = normalizeCustomAvatarState(state);
    const id = String(avatarId || '').trim();
    if (!current.avatars.some((item) => item.id === id)) {
        return { ok: false, error: 'Choose one of your saved avatars.', state: current };
    }
    return { ok: true, state: { ...current, defaultId: id } };
}

export function getDefaultCustomAvatar(state) {
    const current = normalizeCustomAvatarState(state);
    return current.avatars.find((item) => item.id === current.defaultId) || current.avatars[0] || null;
}
