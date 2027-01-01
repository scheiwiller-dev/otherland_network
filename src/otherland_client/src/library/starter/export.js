/**
 * Lazy GLB export for Starter Kit items.
 * Bytes are generated in the browser, cached for the session, and stay
 * deterministic so canister hash deduplication can reuse a previous upload.
 */
import { exportObjectToGlb } from '../convert.js';
import { looksLikeGlb } from '../model.js';
import { buildStarterObject, getStarterItem } from './catalog.js';
import { disposeStarterObject } from './mesh.js';

const glbCache = new Map();
const pending = new Map();

/**
 * Clear starter glb cache.
 * @returns {void}
 */
export function clearStarterGlbCache() {
    glbCache.clear();
    pending.clear();
}

/**
 * Peek starter glb bytes.
 * @param {string} id
 * @returns {*}
 */
export function peekStarterGlbBytes(id) {
    const cached = glbCache.get(id);
    return cached ? cached.bytes : null;
}

async function exportStarterItem(id) {
    const entry = getStarterItem(id);
    if (!entry) {
        throw new Error('That Starter Kit item is not in the catalogue.');
    }
    const object = buildStarterObject(id);
    try {
        const exported = await exportObjectToGlb(object);
        if (!looksLikeGlb(exported.bytes)) {
            throw new Error('Could not export this Starter Kit item to GLB.');
        }
        const record = {
            id: entry.id,
            name: entry.name,
            colliderMode: entry.colliderMode,
            bytes: exported.bytes,
            stats: exported.stats,
        };
        glbCache.set(id, record);
        return record;
    } finally {
        disposeStarterObject(object);
    }
}

/**
 * Return starter glb.
 * @param {string} id
 * @returns {Promise<*>}
 */
export async function getStarterGlb(id) {
    if (!id) throw new Error('Choose a Starter Kit item.');
    const cached = glbCache.get(id);
    if (cached) return cached;
    if (pending.has(id)) return pending.get(id);
    const task = exportStarterItem(id).finally(() => {
        pending.delete(id);
    });
    pending.set(id, task);
    return task;
}

/**
 * Return starter glb bytes.
 * @param {string} id
 * @returns {Promise<*>}
 */
export async function getStarterGlbBytes(id) {
    const record = await getStarterGlb(id);
    return record.bytes;
}
