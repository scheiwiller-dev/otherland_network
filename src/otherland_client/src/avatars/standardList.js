/** Curated world standard avatar list. Library ids are the asset source of truth. */

export const MAX_STANDARD_AVATARS = 16;
export const STANDARD_AVATAR_NAME_MAX = 48;

export function sanitizeAvatarName(value, fallback = 'Avatar') {
    const text = String(value || '').replace(/\s+/g, ' ').trim().slice(0, STANDARD_AVATAR_NAME_MAX);
    return text || fallback;
}

export function normalizeStandardAvatar(input = {}, index = 0) {
    const source = input && typeof input === 'object' ? input : {};
    const khetId = String(source.khetId || source.id || '').trim();
    const libraryId = String(source.libraryId || '').trim();
    const id = String(source.id || khetId || libraryId || '').trim();
    if (!id) return null;
    return {
        id,
        name: sanitizeAvatarName(source.name, `Avatar ${index + 1}`),
        libraryId,
        hash: String(source.hash || '').trim(),
        khetId: khetId || id,
    };
}

export function normalizeStandardAvatarList(input) {
    const rows = Array.isArray(input) ? input : [];
    const seen = new Set();
    const list = [];
    for (const row of rows) {
        const entry = normalizeStandardAvatar(row, list.length);
        if (!entry || seen.has(entry.id)) continue;
        seen.add(entry.id);
        list.push(entry);
        if (list.length >= MAX_STANDARD_AVATARS) break;
    }
    return list;
}

export function addStandardAvatar(list, entry) {
    const current = normalizeStandardAvatarList(list);
    const next = normalizeStandardAvatar(entry, current.length);
    if (!next) return { ok: false, error: 'Choose a Library avatar.', list: current };
    if (current.some((item) => item.id === next.id || (next.libraryId && item.libraryId === next.libraryId))) {
        return { ok: false, error: 'That avatar is already on this world’s list.', list: current };
    }
    if (current.length >= MAX_STANDARD_AVATARS) {
        return { ok: false, error: `A world can keep up to ${MAX_STANDARD_AVATARS} standard avatars.`, list: current };
    }
    return { ok: true, list: [...current, next] };
}

export function removeStandardAvatar(list, avatarId) {
    const current = normalizeStandardAvatarList(list);
    const id = String(avatarId || '').trim();
    return {
        ok: true,
        list: current.filter((item) => item.id !== id && item.khetId !== id),
    };
}

export function renameStandardAvatar(list, avatarId, name) {
    const current = normalizeStandardAvatarList(list);
    const id = String(avatarId || '').trim();
    return {
        ok: true,
        list: current.map((item) => (
            item.id === id || item.khetId === id
                ? { ...item, name: sanitizeAvatarName(name, item.name) }
                : item
        )),
    };
}

/**
 * Prefer the curated list. Empty lists fall back to Avatar khets already in the world
 * so existing nodes keep working after upgrade.
 */
export function resolveWorldStandardAvatars(standardList, worldKhets = {}) {
    const curated = normalizeStandardAvatarList(standardList);
    if (curated.length > 0) return curated;
    const khets = worldKhets && typeof worldKhets === 'object' ? Object.values(worldKhets) : [];
    return khets
        .filter((khet) => khet && khet.khetType === 'Avatar' && khet.khetId)
        .map((khet, index) => normalizeStandardAvatar({
            id: khet.khetId,
            khetId: khet.khetId,
            name: khet.name || `Avatar ${index + 1}`,
            hash: khet.hash || '',
            libraryId: '',
        }, index))
        .filter(Boolean);
}

export function standardAvatarToCanister(entry) {
    const next = normalizeStandardAvatar(entry);
    if (!next) return null;
    return {
        avatarId: next.id,
        name: next.name,
        libraryId: next.libraryId,
        hash: next.hash,
        khetId: next.khetId,
    };
}

export function standardAvatarFromCanister(entry, index = 0) {
    if (!entry || typeof entry !== 'object') return null;
    return normalizeStandardAvatar({
        id: entry.avatarId || entry.id,
        name: entry.name,
        libraryId: entry.libraryId,
        hash: entry.hash,
        khetId: entry.khetId,
    }, index);
}

export function standardAvatarsFromCanister(list) {
    const rows = Array.isArray(list) ? list : [];
    return normalizeStandardAvatarList(rows.map((row, index) => standardAvatarFromCanister(row, index)).filter(Boolean));
}
