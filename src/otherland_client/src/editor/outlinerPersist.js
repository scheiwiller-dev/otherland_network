/**
 * Persist outliner folders and per-khet labels across TreeHouse and user_node.
 * Missing stores load as empty lists so existing worlds stay compatible.
 */
import { nodeSettings } from '../runtime/nodeState.js';
import {
    loadTreehouseOutlinerFolders,
    saveTreehouseOutlinerFolders,
} from '../storage/treehouseStore.js';
import {
    applySceneMetaToKhet,
    folderFromCanister,
    folderToCanister,
    normalizeFolderList,
    sceneMetaFromKhet,
    serializeFolderList,
} from './outlinerFolders.js';
import { applyKhetLabelDefaults } from '../khet/label.js';

let cachedFolders = [];
let cachedSceneMeta = [];

/**
 * Current outliner folders.
 * @returns {*}
 */
export function currentOutlinerFolders() {
    return cachedFolders;
}

/**
 * Set cached outliner folders.
 * @param {Array} folders
 * @returns {*}
 */
export function setCachedOutlinerFolders(folders) {
    cachedFolders = normalizeFolderList(folders);
    return cachedFolders;
}

/**
 * Current khet scene meta.
 * @returns {*}
 */
export function currentKhetSceneMeta() {
    return cachedSceneMeta;
}

function sceneMetaListFromKhets(khets) {
    return Object.values(khets || {})
        .filter((khet) => khet?.khetId && khet.khetType !== 'Avatar')
        .map(sceneMetaFromKhet)
        .filter((entry) => entry.khetId && (entry.customLabel || entry.folderId));
}

/**
 * Apply loaded scene state.
 * @param {Array} khets
 * @param {object} options Fields: folders, sceneMeta.
 * @returns {void}
 */
export function applyLoadedSceneState(khets, { folders = cachedFolders, sceneMeta = cachedSceneMeta } = {}) {
    cachedFolders = normalizeFolderList(folders);
    cachedSceneMeta = Array.isArray(sceneMeta) ? sceneMeta : [];
    const byId = new Map(cachedSceneMeta.map((entry) => [entry.khetId, entry]));
    for (const khet of Object.values(khets || {})) {
        applyKhetLabelDefaults(khet);
        const meta = byId.get(khet.khetId);
        if (meta) applySceneMetaToKhet(khet, meta);
        applyKhetLabelDefaults(khet);
    }
    return { folders: cachedFolders, sceneMeta: cachedSceneMeta };
}

/**
 * Load outliner state for node.
 * @param {object} options Fields: nodeType, storage, peerFolders, peerSceneMeta, getActor.
 * @returns {Promise<void>}
 */
export async function loadOutlinerStateForNode({
    nodeType = nodeSettings.nodeType,
    storage = globalThis.localStorage,
    peerFolders = [],
    peerSceneMeta = [],
    getActor = null,
} = {}) {
    if (nodeType === 0) {
        cachedFolders = normalizeFolderList(loadTreehouseOutlinerFolders(storage));
        cachedSceneMeta = [];
        return { folders: cachedFolders, sceneMeta: cachedSceneMeta };
    }
    if (nodeType === 1) {
        cachedFolders = normalizeFolderList(peerFolders);
        cachedSceneMeta = Array.isArray(peerSceneMeta) ? peerSceneMeta : [];
        return { folders: cachedFolders, sceneMeta: cachedSceneMeta };
    }
    if (typeof getActor === 'function') {
        try {
            const actor = await getActor();
            const folders = actor?.getOutlinerFolders
                ? (await actor.getOutlinerFolders() || []).map(folderFromCanister)
                : [];
            const sceneMeta = actor?.getKhetSceneMeta
                ? (await actor.getKhetSceneMeta() || [])
                : [];
            cachedFolders = normalizeFolderList(folders);
            cachedSceneMeta = Array.isArray(sceneMeta) ? sceneMeta : [];
            return { folders: cachedFolders, sceneMeta: cachedSceneMeta };
        } catch {
            cachedFolders = [];
            cachedSceneMeta = [];
            return { folders: cachedFolders, sceneMeta: cachedSceneMeta };
        }
    }
    cachedFolders = [];
    cachedSceneMeta = [];
    return { folders: cachedFolders, sceneMeta: cachedSceneMeta };
}

async function broadcastOutliner(folders, sceneMeta) {
    try {
        const { online } = await import('../network/peermesh.js');
        online?.send?.('outlinerfolders', serializeFolderList(folders));
        online?.send?.('khetscenemeta', sceneMeta);
    } catch { /* peer sync is best-effort */ }
}

/**
 * Persist outliner folders.
 * @param {Array} folders
 * @param {object} options Fields: nodeType, canBuild, storage, getActor.
 * @returns {Promise<void>}
 */
export async function persistOutlinerFolders(folders, {
    nodeType = nodeSettings.nodeType,
    canBuild = nodeSettings.canBuild,
    storage = globalThis.localStorage,
    getActor = null,
} = {}) {
    const list = serializeFolderList(folders);
    cachedFolders = list;
    await broadcastOutliner(list, cachedSceneMeta);
    if (nodeType === 0) {
        saveTreehouseOutlinerFolders(list, storage);
        return { ok: true, folders: list };
    }
    const canWriteNode = nodeType === 2 || (nodeType === 3 && canBuild);
    if (!canWriteNode) return { ok: true, folders: list, skipped: true };
    if (typeof getActor !== 'function') return { ok: false, error: 'Not connected to a node' };
    try {
        const actor = await getActor();
        if (!actor?.setOutlinerFolders) return { ok: false, error: 'This node cannot store folders yet.' };
        const result = await actor.setOutlinerFolders(list.map(folderToCanister));
        if (result && typeof result === 'object' && 'err' in result) {
            return { ok: false, error: result.err };
        }
        return { ok: true, folders: list };
    } catch (error) {
        return { ok: false, error: error?.message || 'Failed to save folders' };
    }
}

/**
 * Persist khet scene meta.
 * @param {Array} khets
 * @param {object} options Fields: nodeType, canBuild, getActor.
 * @returns {Promise<void>}
 */
export async function persistKhetSceneMeta(khets, {
    nodeType = nodeSettings.nodeType,
    canBuild = nodeSettings.canBuild,
    getActor = null,
} = {}) {
    const entries = sceneMetaListFromKhets(khets);
    cachedSceneMeta = entries;
    await broadcastOutliner(cachedFolders, entries);
    if (nodeType === 0) {
        return { ok: true, sceneMeta: entries };
    }
    const canWriteNode = nodeType === 2 || (nodeType === 3 && canBuild);
    if (!canWriteNode) return { ok: true, sceneMeta: entries, skipped: true };
    if (typeof getActor !== 'function') return { ok: false, error: 'Not connected to a node' };
    try {
        const actor = await getActor();
        if (!actor?.setKhetSceneMeta) return { ok: false, error: 'This node cannot store scene labels yet.' };
        const result = await actor.setKhetSceneMeta(entries);
        if (result && typeof result === 'object' && 'err' in result) {
            return { ok: false, error: result.err };
        }
        return { ok: true, sceneMeta: entries };
    } catch (error) {
        return { ok: false, error: error?.message || 'Failed to save scene labels' };
    }
}

/**
 * Persist outliner world.
 * @param {Array} khets
 * @param {Array} folders
 * @param {object} options
 * @returns {Promise<void>}
 */
export async function persistOutlinerWorld(khets, folders = cachedFolders, options = {}) {
    const folderResult = await persistOutlinerFolders(folders, options);
    const metaResult = await persistKhetSceneMeta(khets, options);
    return {
        ok: folderResult.ok && metaResult.ok,
        folders: folderResult.folders || cachedFolders,
        sceneMeta: metaResult.sceneMeta || cachedSceneMeta,
        error: folderResult.error || metaResult.error,
    };
}

/**
 * Persist placed khet.
 * @param {string} khet
 * @param {Array} khets
 * @param {object} options
 * @returns {Promise<void>}
 */
export async function persistPlacedKhet(khet, khets, options = {}) {
    if (khet) applyKhetLabelDefaults(khet);
    return persistKhetSceneMeta(khets, options);
}
