/** Persist previously connected remote TreeHouses so they can be reopened later. */

export const VISITED_TREEHOUSES_KEY = 'otherland:visitedTreehouses';

function storageOrNull(storage) {
    if (storage) return storage;
    try {
        return globalThis.localStorage || null;
    } catch {
        return null;
    }
}

function normalizeEntry(entry) {
    const peerId = String(entry?.peerId || '').trim();
    if (!peerId) return null;
    const label = String(entry?.label || '').trim() || `TreeHouse ${peerId.slice(0, 8)}`;
    const lastVisitedAt = Number(entry?.lastVisitedAt);
    const ownerPrincipal = String(entry?.ownerPrincipal || '').trim();
    const ownerUsername = String(entry?.ownerUsername || '').trim();
    return {
        peerId,
        label,
        lastVisitedAt: Number.isFinite(lastVisitedAt) && lastVisitedAt > 0 ? lastVisitedAt : 0,
        ownerPrincipal,
        ownerUsername,
    };
}

/**
 * Load visited treehouses.
 * @param {*} storage
 * @returns {Array}
 */
export function loadVisitedTreehouses(storage) {
    const store = storageOrNull(storage);
    if (!store || typeof store.getItem !== 'function') return [];
    try {
        const parsed = JSON.parse(store.getItem(VISITED_TREEHOUSES_KEY) || '[]');
        if (!Array.isArray(parsed)) return [];
        const seen = new Set();
        const entries = [];
        for (const raw of parsed) {
            const entry = normalizeEntry(raw);
            if (!entry || seen.has(entry.peerId)) continue;
            seen.add(entry.peerId);
            entries.push(entry);
        }
        return entries.sort((a, b) => b.lastVisitedAt - a.lastVisitedAt);
    } catch {
        return [];
    }
}

function saveVisitedTreehouses(entries, storage) {
    const store = storageOrNull(storage);
    if (!store || typeof store.setItem !== 'function') return entries;
    store.setItem(VISITED_TREEHOUSES_KEY, JSON.stringify(entries));
    return entries;
}

/**
 * Remember visited treehouse.
 * @param {object} options Fields: peerId, label, lastVisitedAt, ownerPrincipal, ownerUsername.
 * @param {*} storage
 * @returns {void}
 */
export function rememberVisitedTreehouse({
    peerId,
    label,
    lastVisitedAt = Date.now(),
    ownerPrincipal = '',
    ownerUsername = '',
} = {}, storage) {
    const previous = loadVisitedTreehouses(storage).find((entry) => entry.peerId === String(peerId || '').trim());
    const next = normalizeEntry({
        peerId,
        label,
        lastVisitedAt,
        ownerPrincipal: ownerPrincipal || previous?.ownerPrincipal || '',
        ownerUsername: ownerUsername || previous?.ownerUsername || '',
    });
    if (!next) return loadVisitedTreehouses(storage);
    const current = loadVisitedTreehouses(storage).filter((entry) => entry.peerId !== next.peerId);
    current.unshift(next);
    return saveVisitedTreehouses(current, storage);
}

/**
 * Forget visited treehouse.
 * @param {string} peerId
 * @param {*} storage
 * @returns {*}
 */
export function forgetVisitedTreehouse(peerId, storage) {
    const id = String(peerId || '').trim();
    const next = loadVisitedTreehouses(storage).filter((entry) => entry.peerId !== id);
    return saveVisitedTreehouses(next, storage);
}
