/**
 * User-created Scene Outliner folders. Pure helpers so create, nest, move,
 * and safe-delete can be tested without the DOM.
 */

export const MAX_OUTLINER_FOLDERS = 128;
export const MAX_FOLDER_NAME = 80;
export const ROOT_FOLDER_ID = '';

/**
 * Normalize folder name.
 * @param {*} value
 * @returns {*}
 */
export function normalizeFolderName(value) {
    const text = String(value || '').trim().replace(/\s+/g, ' ');
    return text.slice(0, MAX_FOLDER_NAME);
}

/**
 * Normalize folder id.
 * @param {*} value
 * @returns {*}
 */
export function normalizeFolderId(value) {
    return String(value || '').trim().slice(0, 80);
}

/**
 * Normalize folder.
 * @param {object} raw
 * @returns {void}
 */
export function normalizeFolder(raw = {}) {
    const folderId = normalizeFolderId(raw.folderId || raw.id);
    const name = normalizeFolderName(raw.name || raw.label) || 'Folder';
    const parentId = normalizeFolderId(raw.parentId);
    return {
        folderId,
        name,
        parentId: parentId === folderId ? ROOT_FOLDER_ID : parentId,
        collapsed: Boolean(raw.collapsed),
    };
}

/**
 * Normalize folder list.
 * @param {*} list
 * @returns {*}
 */
export function normalizeFolderList(list = []) {
    const seen = new Set();
    const folders = [];
    for (const raw of Array.isArray(list) ? list : []) {
        const folder = normalizeFolder(raw);
        if (!folder.folderId || seen.has(folder.folderId)) continue;
        seen.add(folder.folderId);
        folders.push(folder);
        if (folders.length >= MAX_OUTLINER_FOLDERS) break;
    }
    const ids = new Set(folders.map((folder) => folder.folderId));
    return folders.map((folder) => ({
        ...folder,
        parentId: folder.parentId && ids.has(folder.parentId) ? folder.parentId : ROOT_FOLDER_ID,
    }));
}

/**
 * Folder by id.
 * @param {Array} folders
 * @param {string} folderId
 * @returns {*|null}
 */
export function folderById(folders, folderId) {
    const id = normalizeFolderId(folderId);
    if (!id) return null;
    return (folders || []).find((folder) => folder.folderId === id) || null;
}

/**
 * Child folders.
 * @param {Array} folders
 * @param {string} parentId
 * @returns {*}
 */
export function childFolders(folders, parentId = ROOT_FOLDER_ID) {
    const parent = normalizeFolderId(parentId);
    return normalizeFolderList(folders).filter((folder) => folder.parentId === parent);
}

/**
 * Ancestor ids.
 * @param {Array} folders
 * @param {string} folderId
 * @returns {*}
 */
export function ancestorIds(folders, folderId) {
    const list = normalizeFolderList(folders);
    const ids = [];
    let current = folderById(list, folderId);
    const guard = new Set();
    while (current?.parentId && !guard.has(current.folderId)) {
        guard.add(current.folderId);
        ids.push(current.parentId);
        current = folderById(list, current.parentId);
    }
    return ids;
}

/**
 * Would create cycle.
 * @param {Array} folders
 * @param {string} folderId
 * @param {string} parentId
 * @returns {boolean}
 */
export function wouldCreateCycle(folders, folderId, parentId) {
    const id = normalizeFolderId(folderId);
    const parent = normalizeFolderId(parentId);
    if (!id || !parent) return false;
    if (id === parent) return true;
    return ancestorIds(folders, parent).includes(id) || parent === id;
}

/**
 * Create folder id.
 * @returns {*}
 */
export function createFolderId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `folder-${crypto.randomUUID()}`;
    }
    return `folder-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Create folder.
 * @param {Array} folders
 * @param {object} options Fields: name, parentId, folderId.
 * @returns {void}
 */
export function createFolder(folders, { name = 'Folder', parentId = ROOT_FOLDER_ID, folderId } = {}) {
    const list = normalizeFolderList(folders);
    if (list.length >= MAX_OUTLINER_FOLDERS) {
        return { ok: false, folders: list, error: 'Too many folders' };
    }
    const parent = normalizeFolderId(parentId);
    if (parent && !folderById(list, parent)) {
        return { ok: false, folders: list, error: 'Parent folder not found' };
    }
    const folder = normalizeFolder({
        folderId: folderId || createFolderId(),
        name: normalizeFolderName(name) || 'Folder',
        parentId: parent,
        collapsed: false,
    });
    if (folderById(list, folder.folderId)) {
        return { ok: false, folders: list, error: 'Folder already exists' };
    }
    return { ok: true, folders: [...list, folder], folder };
}

/**
 * Rename folder.
 * @param {Array} folders
 * @param {string} folderId
 * @param {string} name
 * @returns {object}
 */
export function renameFolder(folders, folderId, name) {
    const list = normalizeFolderList(folders);
    const nextName = normalizeFolderName(name);
    if (!nextName) return { ok: false, folders: list, error: 'Folder name is required' };
    const id = normalizeFolderId(folderId);
    if (!folderById(list, id)) return { ok: false, folders: list, error: 'Folder not found' };
    return {
        ok: true,
        folders: list.map((folder) => (folder.folderId === id ? { ...folder, name: nextName } : folder)),
    };
}

/**
 * Set folder collapsed.
 * @param {Array} folders
 * @param {string} folderId
 * @param {*} collapsed
 * @returns {object}
 */
export function setFolderCollapsed(folders, folderId, collapsed) {
    const list = normalizeFolderList(folders);
    const id = normalizeFolderId(folderId);
    if (!folderById(list, id)) return { ok: false, folders: list, error: 'Folder not found' };
    return {
        ok: true,
        folders: list.map((folder) => (
            folder.folderId === id ? { ...folder, collapsed: Boolean(collapsed) } : folder
        )),
    };
}

/**
 * Nest folder.
 * @param {Array} folders
 * @param {string} folderId
 * @param {string} parentId
 * @returns {object}
 */
export function nestFolder(folders, folderId, parentId) {
    const list = normalizeFolderList(folders);
    const id = normalizeFolderId(folderId);
    const parent = normalizeFolderId(parentId);
    if (!folderById(list, id)) return { ok: false, folders: list, error: 'Folder not found' };
    if (parent && !folderById(list, parent)) {
        return { ok: false, folders: list, error: 'Parent folder not found' };
    }
    if (wouldCreateCycle(list, id, parent)) {
        return { ok: false, folders: list, error: 'Cannot nest a folder inside itself' };
    }
    return {
        ok: true,
        folders: list.map((folder) => (folder.folderId === id ? { ...folder, parentId: parent } : folder)),
    };
}

/**
 * Assign item folder.
 * @param {string} khet
 * @param {string} folderId
 * @param {Array} folders
 * @returns {*}
 */
export function assignItemFolder(khet, folderId, folders = []) {
    if (!khet) return khet;
    const id = normalizeFolderId(folderId);
    khet.folderId = id && folderById(folders, id) ? id : ROOT_FOLDER_ID;
    return khet;
}

/**
 * Delete a folder without deleting scene objects. Child folders and items move
 * up to the deleted folder's parent (or the outliner root).
 */
export function deleteFolderSafely(folders, folderId, khets = []) {
    const list = normalizeFolderList(folders);
    const id = normalizeFolderId(folderId);
    const target = folderById(list, id);
    if (!target) {
        return { ok: false, folders: list, khets, movedKhetIds: [], error: 'Folder not found' };
    }
    const parentId = target.parentId || ROOT_FOLDER_ID;
    const nextFolders = list
        .filter((folder) => folder.folderId !== id)
        .map((folder) => (folder.parentId === id ? { ...folder, parentId } : folder));
    const movedKhetIds = [];
    const nextKhets = (Array.isArray(khets) ? khets : Object.values(khets || {})).map((khet) => {
        if (!khet || normalizeFolderId(khet.folderId) !== id) return khet;
        movedKhetIds.push(khet.khetId);
        return { ...khet, folderId: parentId };
    });
    return {
        ok: true,
        folders: nextFolders,
        khets: nextKhets,
        movedKhetIds,
        parentId,
        deleted: target,
    };
}

/**
 * Items in folder.
 * @param {Array} khets
 * @param {string} folderId
 * @returns {*}
 */
export function itemsInFolder(khets, folderId) {
    const id = normalizeFolderId(folderId);
    return (Array.isArray(khets) ? khets : Object.values(khets || {}))
        .filter((khet) => khet?.khetId && normalizeFolderId(khet.folderId) === id);
}

/**
 * Unfiled khets.
 * @param {Array} khets
 * @param {Array} folders
 * @returns {*}
 */
export function unfiledKhets(khets, folders) {
    const ids = new Set(normalizeFolderList(folders).map((folder) => folder.folderId));
    return (Array.isArray(khets) ? khets : Object.values(khets || {}))
        .filter((khet) => khet?.khetId && !ids.has(normalizeFolderId(khet.folderId)));
}

/**
 * Serialize folder list.
 * @param {Array} folders
 * @returns {*}
 */
export function serializeFolderList(folders) {
    return normalizeFolderList(folders).map((folder) => ({
        folderId: folder.folderId,
        name: folder.name,
        parentId: folder.parentId,
        collapsed: Boolean(folder.collapsed),
    }));
}

/**
 * Folder from canister.
 * @param {string} folder
 * @returns {void}
 */
export function folderFromCanister(folder = {}) {
    return normalizeFolder(folder);
}

/**
 * Folder to canister.
 * @param {string} folder
 * @returns {void}
 */
export function folderToCanister(folder = {}) {
    const next = normalizeFolder(folder);
    return {
        folderId: next.folderId,
        name: next.name,
        parentId: next.parentId,
        collapsed: Boolean(next.collapsed),
    };
}

/**
 * Scene meta from khet.
 * @param {string} khet
 * @returns {void}
 */
export function sceneMetaFromKhet(khet = {}) {
    return {
        khetId: String(khet.khetId || ''),
        customLabel: String(khet.label || khet.customLabel || '').trim().slice(0, 80),
        folderId: normalizeFolderId(khet.folderId),
    };
}

/**
 * Apply scene meta to khet.
 * @param {string} khet
 * @param {object} meta
 * @returns {*}
 */
export function applySceneMetaToKhet(khet, meta) {
    if (!khet) return khet;
    const customLabel = meta?.customLabel || meta?.label;
    if (customLabel) khet.label = String(customLabel).trim().slice(0, 80);
    if (meta && Object.prototype.hasOwnProperty.call(meta, 'folderId')) {
        khet.folderId = normalizeFolderId(meta.folderId);
    }
    return khet;
}

/**
 * Unique folder name.
 * @param {Array} folders
 * @param {string} baseName
 * @param {string} parentId
 * @returns {*}
 */
export function uniqueFolderName(folders, baseName, parentId = ROOT_FOLDER_ID) {
    const base = normalizeFolderName(baseName) || 'Folder';
    const siblings = childFolders(folders, parentId).map((folder) => folder.name.toLowerCase());
    if (!siblings.includes(base.toLowerCase())) return base;
    let index = 2;
    while (siblings.includes(`${base} ${index}`.toLowerCase())) index += 1;
    return `${base} ${index}`;
}
