/** Local-only API keys for optional online model sources. Never hardcode keys. */

const KEY_PREFIX = 'otherland.sourceApiKey.';

function store(storage) {
    if (storage && typeof storage.getItem === 'function') return storage;
    if (typeof localStorage !== 'undefined') return localStorage;
    return null;
}

export function readSourceApiKey(id, storage) {
    const db = store(storage);
    if (!db || !id) return '';
    const value = db.getItem(KEY_PREFIX + id);
    return typeof value === 'string' ? value.trim() : '';
}

export function writeSourceApiKey(id, value, storage) {
    const db = store(storage);
    if (!db || !id) return;
    const clean = typeof value === 'string' ? value.trim() : '';
    if (!clean) {
        db.removeItem(KEY_PREFIX + id);
        return;
    }
    db.setItem(KEY_PREFIX + id, clean);
}

export function clearSourceApiKey(id, storage) {
    const db = store(storage);
    if (!db || !id) return;
    db.removeItem(KEY_PREFIX + id);
}
