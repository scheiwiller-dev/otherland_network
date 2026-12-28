/** Persist TreeHouse open/closed hosting so login can restore it. */

export const TREEHOUSE_HOSTING_KEY = 'otherland:treehouseHosting';

function storageOrNull(storage) {
    if (storage) return storage;
    try {
        return globalThis.localStorage || null;
    } catch {
        return null;
    }
}

export function normalizeHostingState(value) {
    const raw = String(value || '').trim().toLowerCase();
    if (raw === 'open' || raw === 'true' || raw === '1') return 'open';
    return 'closed';
}

export function loadTreehouseHosting(storage) {
    const store = storageOrNull(storage);
    if (!store || typeof store.getItem !== 'function') return 'closed';
    return normalizeHostingState(store.getItem(TREEHOUSE_HOSTING_KEY));
}

export function saveTreehouseHosting(open, storage) {
    const store = storageOrNull(storage);
    const state = open ? 'open' : 'closed';
    if (store && typeof store.setItem === 'function') {
        store.setItem(TREEHOUSE_HOSTING_KEY, state);
    }
    return state;
}

export function treehouseHostingOpen(storage) {
    return loadTreehouseHosting(storage) === 'open';
}

/**
 * Restore persisted open/closed hosting.
 * Maintenance stays in maintenance; closed stays closed.
 */
export function restoredHostingOpen({
    stored = 'closed',
    phase = 'live',
} = {}) {
    if (phase === 'editing' || phase === 'ejecting') {
        return stored === 'open';
    }
    return stored === 'open';
}
