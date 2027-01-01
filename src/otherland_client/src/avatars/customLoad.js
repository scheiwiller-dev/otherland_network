/** Register a Profile custom avatar as a local Avatar khet so load/sync stay on the existing path. */

import { createKhetFromBytes } from '../khet/create.js';
import { khetController } from '../khet/controller.js';
import { saveToCache } from '../storage/idbCache.js';
import { getLibraryBytes, getLibraryEntry } from '../library/store.js';
import { fetchRemoteGlb } from '../library/remote.js';
import { resolveLibraryGlb } from '../library/resolve.js';
import { customAvatarSyncId } from './policy.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('avatars/customLoad');

/**
 * Resolve custom avatar bytes.
 * @param {*} custom
 * @param {object} options Fields: getEntry, getBytes, fetchGlb.
 * @returns {Promise<void>}
 */
export async function resolveCustomAvatarBytes(custom, {
    getEntry = getLibraryEntry,
    getBytes = getLibraryBytes,
    fetchGlb = fetchRemoteGlb,
} = {}) {
    if (!custom?.libraryId) return { ok: false, error: 'Custom avatar is missing a Library id.' };
    const entry = await getEntry(custom.libraryId);
    const resolved = await resolveLibraryGlb(entry, { getBytes, fetchGlb });
    if (!resolved.ok) return { ok: false, error: resolved.message };
    return { ok: true, bytes: resolved.bytes, entry };
}

/**
 * Ensure custom avatar khet.
 * @param {*} custom
 * @param {Array} deps
 * @returns {Promise<void>}
 */
export async function ensureCustomAvatarKhet(custom, deps = {}) {
    const syncId = customAvatarSyncId(custom?.id);
    if (!syncId) return { ok: false, error: 'Custom avatar id is missing.' };
    const existing = khetController.getKhet(syncId);
    if (existing?.gltfData) return { ok: true, khetId: syncId, khet: existing };

    const resolved = await resolveCustomAvatarBytes(custom, deps);
    if (!resolved.ok) return resolved;
    try {
        const khet = await createKhetFromBytes(resolved.bytes, 'Avatar', {
            khetId: syncId,
            name: custom.name || resolved.entry?.name || 'Custom avatar',
        });
        khetController.khets[syncId] = khet;
        await saveToCache(syncId, khet);
        return { ok: true, khetId: syncId, khet };
    } catch (error) {
        log.error('Could not prepare custom avatar:', error);
        return { ok: false, error: 'Could not load that custom avatar.' };
    }
}

/**
 * Register remote custom avatar.
 * @param {string} avatarId
 * @param {Array} bytes
 * @param {string} name
 * @returns {*|null}
 */
export function registerRemoteCustomAvatar(avatarId, bytes, name = 'Custom avatar') {
    if (!avatarId || !bytes) return null;
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    khetController.khets[avatarId] = {
        ...(khetController.khets[avatarId] || {}),
        khetId: avatarId,
        khetType: 'Avatar',
        name,
        gltfData: data,
        gltfDataSize: data.byteLength,
        position: [0, 0, 0],
        scale: [1, 1, 1],
        rotation: [0, 0, 0],
    };
    return khetController.khets[avatarId];
}
