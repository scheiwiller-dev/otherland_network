import { applyKhetPoseDefaults } from '../khet/pose.js';

const LOCAL_KHETS_KEY = 'localKhets';
const ENVIRONMENT_KEY = 'treehouseEnvironment';

/** Read TreeHouse khet metadata from localStorage. */
export function loadLocalKhets(storage = globalThis.localStorage) {
    if (!storage || typeof storage.getItem !== 'function') return {};
    const saved = storage.getItem(LOCAL_KHETS_KEY);
    if (!saved) return {};
    try {
        const parsed = JSON.parse(saved);
        if (!parsed || typeof parsed !== 'object') return {};
        for (const khet of Object.values(parsed)) {
            applyKhetPoseDefaults(khet);
        }
        return parsed;
    } catch {
        return {};
    }
}

/** Persist TreeHouse khet metadata to localStorage. */
export function saveLocalKhets(localKhets, storage = globalThis.localStorage) {
    if (!storage || typeof storage.setItem !== 'function') return;
    storage.setItem(LOCAL_KHETS_KEY, JSON.stringify(localKhets || {}));
}

/** Read TreeHouse sky, lighting, and fog settings. */
export function loadTreehouseEnvironment(storage = globalThis.localStorage) {
    if (!storage || typeof storage.getItem !== 'function') return {};
    const saved = storage.getItem(ENVIRONMENT_KEY);
    if (!saved) return {};
    try {
        const parsed = JSON.parse(saved);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

/** Persist TreeHouse sky, lighting, and fog settings. */
export function saveTreehouseEnvironment(environment, storage = globalThis.localStorage) {
    if (!storage || typeof storage.setItem !== 'function') return;
    storage.setItem(ENVIRONMENT_KEY, JSON.stringify(environment || {}));
}
