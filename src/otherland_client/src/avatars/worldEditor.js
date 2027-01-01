/** Add or remove world standard avatars from Library GLBs via the existing khet pipeline. */

import { nodeSettings } from '../runtime/nodeState.js';
import { khetController } from '../khet/controller.js';
import { createKhetFromBytes } from '../khet/create.js';
import { saveTreehouseKhet } from '../khet/placeLocal.js';
import { saveToCache } from '../storage/idbCache.js';
import { getLibraryBytes, getLibraryEntry } from '../library/store.js';
import { fetchRemoteGlb } from '../library/remote.js';
import { resolveLibraryGlb } from '../library/resolve.js';
import { addStandardAvatar, removeStandardAvatar } from './standardList.js';
import { persistWorldStandardAvatars } from './persist.js';
import { avatarSession } from './session.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('avatars/worldEditor');

async function persistList(list) {
    const result = await persistWorldStandardAvatars(list, {
        nodeType: nodeSettings.nodeType,
        canBuild: nodeSettings.canBuild || nodeSettings.nodeType === 0 || nodeSettings.nodeType === 2,
        getActor: async () => {
            const { getUserNodeActor } = await import('../nodes/nodeManager.js');
            return getUserNodeActor();
        },
    });
    if (result.ok) avatarSession.setWorldConfig({ ...avatarSession, standardAvatars: result.standardAvatars });
    return result;
}

async function placeStandardAvatarKhet(bytes, name) {
    const khet = await createKhetFromBytes(bytes, 'Avatar', { name });
    if (nodeSettings.nodeType === 0) {
        await saveTreehouseKhet(khet, { saveToCache, nodeSettings, khetController });
        return khet;
    }
    const { uploadKhet } = await import('../khet/upload.js');
    await uploadKhet(khet);
    khetController.khets[khet.khetId] = khet;
    return khet;
}

/**
 * Add world standard avatar from library.
 * @param {string} libraryId
 * @param {string} name
 * @returns {Promise<object>}
 */
export async function addWorldStandardAvatarFromLibrary(libraryId, name = '') {
    if (!libraryId) return { ok: false, error: 'Add a model to your Library first.' };
    const entry = await getLibraryEntry(libraryId);
    const resolved = await resolveLibraryGlb(entry, {
        getBytes: getLibraryBytes,
        fetchGlb: fetchRemoteGlb,
    });
    if (!resolved.ok) return { ok: false, error: resolved.message };
    try {
        const khet = await placeStandardAvatarKhet(resolved.bytes, name || entry?.name || 'Avatar');
        const added = addStandardAvatar(avatarSession.standardAvatars, {
            id: khet.khetId,
            name: name || entry?.name || khet.name || 'Avatar',
            libraryId,
            hash: khet.hash,
            khetId: khet.khetId,
        });
        if (!added.ok) return added;
        const saved = await persistList(added.list);
        if (!saved.ok) return saved;
        return { ok: true, list: saved.standardAvatars, khetId: khet.khetId };
    } catch (error) {
        log.error('Could not add standard avatar:', error);
        return { ok: false, error: error?.message || 'Could not add that avatar.' };
    }
}

/**
 * Remove world standard avatar.
 * @param {string} avatarId
 * @returns {Promise<*>}
 */
export async function removeWorldStandardAvatar(avatarId) {
    const removed = removeStandardAvatar(avatarSession.standardAvatars, avatarId);
    return persistList(removed.list);
}

/**
 * Rename world standard avatar.
 * @param {string} avatarId
 * @param {string} name
 * @returns {Promise<*>}
 */
export async function renameWorldStandardAvatar(avatarId, name) {
    const { renameStandardAvatar } = await import('./standardList.js');
    const renamed = renameStandardAvatar(avatarSession.standardAvatars, avatarId, name);
    return persistList(renamed.list);
}
