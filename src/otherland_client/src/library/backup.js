/**
 * Portable Library and TreeHouse backup.
 * Bundles are JSON so they can be downloaded, validated, and restored later.
 */
import { getFromCache, saveToCache } from '../storage/idbCache.js';
import { loadLocalKhets, saveLocalKhets } from '../storage/treehouseStore.js';
import {
    getLibraryBytes,
    getLibraryEntry,
    listLibraryEntries,
    saveLibraryEntry,
} from './store.js';
import {
    looksLikeGlb,
    normalizeLibraryEntry,
} from './model.js';

export const BACKUP_FORMAT = 'otherland-library-backup';
export const BACKUP_VERSION = 1;

export const BACKUP_MESSAGES = {
    invalid: 'This file is not an Otherland Library backup.',
    empty: 'This backup has no Library resources or TreeHouse objects to import.',
    readFailed: 'Could not read this backup file.',
};

function bytesToBase64(bytes) {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const chunk = 0x8000;
    let binary = '';
    for (let i = 0; i < view.length; i += chunk) {
        binary += String.fromCharCode(...view.subarray(i, i + chunk));
    }
    return btoa(binary);
}

function base64ToBytes(text) {
    if (typeof text !== 'string' || !text) return null;
    try {
        const binary = atob(text.replace(/\s/g, ''));
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i) & 0xff;
        return bytes;
    } catch {
        return null;
    }
}

function asBytes(data) {
    if (!data) return null;
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data)) {
        return new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
    }
    return null;
}

function cloneJson(value) {
    return JSON.parse(JSON.stringify(value));
}

/**
 * Parse backup text.
 * @param {string} text
 * @returns {object}
 */
export function parseBackupText(text) {
    if (typeof text !== 'string' || !text.trim()) {
        return { ok: false, message: BACKUP_MESSAGES.invalid };
    }
    try {
        return validateBackupBundle(JSON.parse(text));
    } catch {
        return { ok: false, message: BACKUP_MESSAGES.invalid };
    }
}

/**
 * Validate backup bundle.
 * @param {object} raw
 * @returns {object}
 */
export function validateBackupBundle(raw) {
    if (!raw || typeof raw !== 'object') {
        return { ok: false, message: BACKUP_MESSAGES.invalid };
    }
    if (raw.format !== BACKUP_FORMAT || raw.version !== BACKUP_VERSION) {
        return { ok: false, message: BACKUP_MESSAGES.invalid };
    }
    const entries = Array.isArray(raw.entries) ? raw.entries : [];
    const treehouse = raw.treehouse && typeof raw.treehouse === 'object' ? raw.treehouse : null;
    const localKhets = treehouse && treehouse.localKhets && typeof treehouse.localKhets === 'object'
        ? treehouse.localKhets
        : null;
    const blobs = treehouse && treehouse.blobs && typeof treehouse.blobs === 'object'
        ? treehouse.blobs
        : null;
    if (!entries.length && !(localKhets && Object.keys(localKhets).length)) {
        return { ok: false, message: BACKUP_MESSAGES.empty };
    }
    return {
        ok: true,
        bundle: {
            format: BACKUP_FORMAT,
            version: BACKUP_VERSION,
            exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : null,
            entries,
            treehouse: localKhets || blobs ? { localKhets: localKhets || {}, blobs: blobs || {} } : null,
        },
    };
}

/**
 * Build library backup.
 * @param {object} options Fields: includeTreehouse, listEntries, getBytes, loadKhets, readCache, now.
 * @returns {Promise<void>}
 */
export async function buildLibraryBackup({
    includeTreehouse = true,
    listEntries = listLibraryEntries,
    getBytes = getLibraryBytes,
    loadKhets = loadLocalKhets,
    readCache = getFromCache,
    now = new Date().toISOString(),
} = {}) {
    const entries = [];
    for (const entry of await listEntries()) {
        const record = { ...normalizeLibraryEntry(entry) };
        if (record.source !== 'url') {
            const bytes = await getBytes(record.id);
            if (bytes && looksLikeGlb(bytes)) {
                record.bytesBase64 = bytesToBase64(bytes);
                record.byteSize = bytes.byteLength;
            }
        }
        entries.push(record);
    }

    let treehouse = null;
    if (includeTreehouse) {
        const localKhets = cloneJson(loadKhets() || {});
        const blobs = {};
        for (const khetId of Object.keys(localKhets)) {
            try {
                const cached = await readCache(khetId);
                const bytes = asBytes(cached && (cached.gltfData || cached));
                if (bytes && looksLikeGlb(bytes)) blobs[khetId] = bytesToBase64(bytes);
            } catch {
                // Cache misses stay metadata-only.
            }
        }
        treehouse = { localKhets, blobs };
    }

    return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: now,
        entries,
        treehouse,
    };
}

function sanitizeImportedEntry(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id) return null;
    const entry = normalizeLibraryEntry({
        id: raw.id,
        name: typeof raw.name === 'string' ? raw.name : 'Imported resource',
        source: raw.source === 'url' ? 'url' : 'file',
        filename: typeof raw.filename === 'string' ? raw.filename : (raw.source === 'url' ? null : 'model.glb'),
        url: raw.source === 'url' && typeof raw.url === 'string' ? raw.url : null,
        mime: 'model/gltf-binary',
        byteSize: typeof raw.byteSize === 'number' ? raw.byteSize : null,
        folder: raw.folder,
        tags: raw.tags,
        createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
        updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    });
    if (entry.source === 'url' && !entry.url) return null;
    return entry;
}

/**
 * Import library backup.
 * @param {*} bundle
 * @param {object} options Fields: confirmDuplicate, getEntry, saveEntry, loadKhets, saveKhets, writeCache, readCache.
 * @returns {Promise<void>}
 */
export async function importLibraryBackup(bundle, {
    confirmDuplicate,
    getEntry = getLibraryEntry,
    saveEntry = saveLibraryEntry,
    loadKhets = loadLocalKhets,
    saveKhets = saveLocalKhets,
    writeCache = saveToCache,
    readCache = getFromCache,
} = {}) {
    const checked = validateBackupBundle(bundle);
    if (!checked.ok) return checked;

    const skipped = [];
    const imported = [];
    const warnings = [];
    let replaceDuplicates = null;

    for (const raw of checked.bundle.entries) {
        const entry = sanitizeImportedEntry(raw);
        if (!entry) {
            skipped.push(raw && raw.id ? raw.id : 'invalid');
            continue;
        }
        let bytes = null;
        if (entry.source !== 'url') {
            bytes = base64ToBytes(raw.bytesBase64);
            if (!bytes || !looksLikeGlb(bytes)) {
                warnings.push(`${entry.name} was skipped because its GLB data is missing or invalid.`);
                skipped.push(entry.id);
                continue;
            }
            entry.byteSize = bytes.byteLength;
        }
        const existing = await getEntry(entry.id);
        if (existing) {
            if (replaceDuplicates == null && typeof confirmDuplicate === 'function') {
                replaceDuplicates = Boolean(await confirmDuplicate(existing, entry));
            }
            if (!replaceDuplicates) {
                skipped.push(entry.id);
                continue;
            }
        }
        await saveEntry(entry, bytes || undefined);
        imported.push(entry.id);
    }

    let treehouseImported = 0;
    if (checked.bundle.treehouse) {
        const current = { ...(loadKhets() || {}) };
        const incoming = checked.bundle.treehouse.localKhets || {};
        const blobs = checked.bundle.treehouse.blobs || {};
        for (const [khetId, metadata] of Object.entries(incoming)) {
            if (!khetId || !metadata || typeof metadata !== 'object') continue;
            current[khetId] = { ...metadata, khetId };
            const bytes = base64ToBytes(blobs[khetId]);
            if (bytes && looksLikeGlb(bytes)) {
                const cached = await readCache(khetId).catch(() => null);
                const record = cached && typeof cached === 'object' ? { ...cached } : { ...metadata, khetId };
                record.gltfData = bytes;
                record.gltfDataSize = bytes.byteLength;
                await writeCache(khetId, record);
            }
            treehouseImported += 1;
        }
        saveKhets(current);
    }

    return {
        ok: true,
        imported: imported.length,
        skipped: skipped.length,
        treehouseImported,
        warnings,
    };
}

/**
 * Backup file name.
 * @param {*} now
 * @returns {*}
 */
export function backupFileName(now = new Date()) {
    const stamp = now.toISOString().slice(0, 19).replace(/[:T]/g, '-');
    return `otherland-library-${stamp}.json`;
}

/**
 * Download backup bundle.
 * @param {*} bundle
 * @param {string} filename
 * @returns {void}
 * Side effect: Touches the DOM.
 */
export function downloadBackupBundle(bundle, filename = backupFileName()) {
    const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
}
