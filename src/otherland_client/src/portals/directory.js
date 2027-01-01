/** World directory, bookmarks, and portal destination rules. */

export const DEFAULT_MOBILE_MS = 60000;
const BOOKMARK_KEY = 'portalBookmarks';

/**
 * Normalize destination mode.
 * @param {*} value
 * @returns {*}
 */
export function normalizeDestinationMode(value) {
    return value === 'dialable' ? 'dialable' : 'fixed';
}

/**
 * Return whether redial portal is allowed.
 * @param {object} options Fields: destinationMode, canInteract.
 * @returns {boolean}
 */
export function canRedialPortal({ destinationMode, canInteract = true } = {}) {
    return normalizeDestinationMode(destinationMode) === 'dialable' && canInteract !== false;
}

/**
 * Return whether deploy mobile portal is allowed.
 * @param {object} options Fields: canInteract.
 * @returns {boolean}
 */
export function canDeployMobilePortal({ canInteract = true } = {}) {
    return canInteract !== false;
}

function text(value, max = 80) {
    return String(value || '').trim().slice(0, max);
}

/**
 * Normalize directory entry.
 * @param {object} raw
 * @returns {void}
 */
export function normalizeDirectoryEntry(raw = {}) {
    const id = text(raw.id || raw.canisterId || raw.targetNodeId, 80);
    if (!id) return null;
    return {
        id,
        name: text(raw.name || raw.title || raw.username || id, 80),
        source: raw.source === 'bookmark' || raw.source === 'direct' ? raw.source : 'directory',
        zenith: text(raw.zenith || '#14283a', 16),
        horizon: text(raw.horizon || '#c5e4f3', 16),
        ground: text(raw.ground || '#3d5a4c', 16),
    };
}

/**
 * Merge directory.
 * @param {object} options Fields: nodes, bookmarks, directId.
 * @returns {void}
 */
export function mergeDirectory({ nodes = [], bookmarks = [], directId = '' } = {}) {
    const seen = new Set();
    const out = [];
    const push = (entry) => {
        const item = normalizeDirectoryEntry(entry);
        if (!item || seen.has(item.id)) return;
        seen.add(item.id);
        out.push(item);
    };
    for (const node of nodes) push(node);
    for (const bookmark of bookmarks) push({ ...bookmark, source: 'bookmark' });
    if (directId) push({ id: directId, name: directId, source: 'direct' });
    return out;
}

/**
 * Load bookmarks.
 * @param {*} storage
 * @returns {Array}
 * Side effect: Reads or writes browser storage.
 */
export function loadBookmarks(storage = globalThis.localStorage) {
    if (!storage?.getItem) return [];
    try {
        const parsed = JSON.parse(storage.getItem(BOOKMARK_KEY) || '[]');
        return Array.isArray(parsed) ? parsed.map(normalizeDirectoryEntry).filter(Boolean) : [];
    } catch {
        return [];
    }
}

/**
 * Save bookmark.
 * @param {number} entry
 * @param {*} storage
 * @returns {Array}
 * Side effect: Reads or writes browser storage.
 */
export function saveBookmark(entry, storage = globalThis.localStorage) {
    if (!storage?.setItem) return [];
    const next = mergeDirectory({ bookmarks: [...loadBookmarks(storage), entry] });
    storage.setItem(BOOKMARK_KEY, JSON.stringify(next));
    return next;
}

/**
 * Sky from node id.
 * @param {string} nodeId
 * @returns {object}
 */
export function skyFromNodeId(nodeId = '') {
    let hash = 0;
    for (const char of String(nodeId)) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
    const zenith = `#${((hash >> 8) & 0xffffff).toString(16).padStart(6, '0')}`;
    const horizon = `#${(hash & 0xffffff).toString(16).padStart(6, '0')}`;
    return { zenith, horizon, ground: '#3d5a4c' };
}

/**
 * Preview for node.
 * @param {string} nodeId
 * @param {number} directory
 * @returns {*}
 */
export function previewForNode(nodeId, directory = []) {
    const match = directory.find((entry) => entry.id === nodeId);
    const sky = skyFromNodeId(nodeId);
    return normalizeDirectoryEntry({
        id: nodeId,
        name: match?.name || nodeId || 'Destination',
        source: match?.source || 'directory',
        zenith: match?.zenith || sky.zenith,
        horizon: match?.horizon || sky.horizon,
        ground: match?.ground || sky.ground,
    }) || {
        id: 'offline',
        name: 'Destination',
        source: 'directory',
        zenith: '#14283a',
        horizon: '#c5e4f3',
        ground: '#3d5a4c',
    };
}

/**
 * Mobile expires at.
 * @param {*} now
 * @param {Array} durationMs
 * @returns {*}
 */
export function mobileExpiresAt(now = Date.now(), durationMs = DEFAULT_MOBILE_MS) {
    const duration = Number.isFinite(Number(durationMs)) ? Math.max(1000, Number(durationMs)) : DEFAULT_MOBILE_MS;
    return now + duration;
}

/**
 * Return whether mobile expired.
 * @param {*} portal
 * @param {*} now
 * @returns {boolean}
 */
export function isMobileExpired(portal, now = Date.now()) {
    if (!portal?.mobile && !portal?.definition?.mobile) return false;
    const expiresAt = portal.expiresAt || portal.definition?.expiresAt || 0;
    return expiresAt > 0 && now >= expiresAt;
}
