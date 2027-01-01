/**
 * Reusable custom texture library.
 * Entries are content-addressed by SHA-256 so the same image is stored once.
 * Lives in OtherlandLibrary beside GLB entries, without touching KhetCache.
 */
import { computeSHA256 } from '../utils/sha256.js';
import { toArrayBuffer } from './bytes.js';

const DB_NAME = 'OtherlandLibrary';
const DB_VERSION = 2;
const TEXTURES = 'textures';

const memoryStore = new Map();

function hasIndexedDb() {
    return typeof indexedDB !== 'undefined';
}

function bytesView(bytes) {
    if (!bytes) return null;
    if (bytes instanceof Uint8Array) return bytes;
    if (bytes instanceof ArrayBuffer) return new Uint8Array(bytes);
    if (ArrayBuffer.isView(bytes)) {
        return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }
    return null;
}

function normalizeTextureRecord(record) {
    if (!record?.hash) return null;
    const bytes = bytesView(record.bytes) || bytesView(record.data);
    return {
        hash: String(record.hash),
        name: String(record.name || 'Texture'),
        mime: String(record.mime || 'image/webp'),
        byteSize: Number(record.byteSize) || (bytes ? bytes.byteLength : 0),
        createdAt: record.createdAt || new Date().toISOString(),
        lastUsedAt: record.lastUsedAt || record.createdAt || new Date().toISOString(),
        bytes,
    };
}

function openDb() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains('entries')) {
                db.createObjectStore('entries', { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains('blobs')) {
                db.createObjectStore('blobs', { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains(TEXTURES)) {
                db.createObjectStore(TEXTURES, { keyPath: 'hash' });
            }
        };
    });
}

function settle(db, transaction, resolve, reject, readResult) {
    let settled = false;
    const end = (fn, value) => {
        if (settled) return;
        settled = true;
        db.close();
        fn(value);
    };
    transaction.oncomplete = () => end(resolve, readResult ? readResult() : undefined);
    transaction.onerror = () => end(reject, transaction.error);
    transaction.onabort = () => end(reject, transaction.error || new Error('Texture library storage was aborted'));
}

async function idbGet(hash) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        let result = null;
        const transaction = db.transaction([TEXTURES], 'readonly');
        const request = transaction.objectStore(TEXTURES).get(hash);
        request.onsuccess = () => {
            result = request.result || null;
        };
        settle(db, transaction, resolve, reject, () => result);
    });
}

async function idbPut(record) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([TEXTURES], 'readwrite');
        transaction.objectStore(TEXTURES).put({
            hash: record.hash,
            name: record.name,
            mime: record.mime,
            byteSize: record.byteSize,
            createdAt: record.createdAt,
            lastUsedAt: record.lastUsedAt,
            data: toArrayBuffer(record.bytes),
        });
        settle(db, transaction, resolve, reject);
    });
}

async function idbList() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        let result = [];
        const transaction = db.transaction([TEXTURES], 'readonly');
        const request = transaction.objectStore(TEXTURES).getAll();
        request.onsuccess = () => {
            result = request.result || [];
        };
        settle(db, transaction, resolve, reject, () => result);
    });
}

/**
 * Hash texture bytes.
 * @param {Array} bytes
 * @returns {Promise<string>}
 */
export async function hashTextureBytes(bytes) {
    const view = bytesView(bytes);
    if (!view || !view.byteLength) return '';
    return computeSHA256(view);
}

/**
 * Save texture entry.
 * @param {object} options Fields: name, mime, bytes, now.
 * @returns {Promise<void>}
 */
export async function saveTextureEntry({
    name,
    mime,
    bytes,
    now = new Date().toISOString(),
} = {}) {
    const view = bytesView(bytes);
    if (!view || !view.byteLength) {
        throw new Error('Choose an image to save in the texture library.');
    }
    const hash = await hashTextureBytes(view);
    const existing = await getTextureEntry(hash);
    const record = normalizeTextureRecord({
        hash,
        name: existing?.name || name || 'Texture',
        mime: mime || existing?.mime || 'image/webp',
        byteSize: view.byteLength,
        createdAt: existing?.createdAt || now,
        lastUsedAt: now,
        bytes: existing?.bytes || view,
    });
    if (hasIndexedDb()) {
        await idbPut(record);
    } else {
        memoryStore.set(hash, record);
    }
    return { ...record, reused: Boolean(existing) };
}

/**
 * Return texture entry.
 * @param {boolean} hash
 * @returns {Promise<*|null>}
 */
export async function getTextureEntry(hash) {
    if (!hash) return null;
    if (hasIndexedDb()) {
        try {
            const row = await idbGet(hash);
            return row ? normalizeTextureRecord(row) : null;
        } catch {
            // Fall through to the in-memory store used by tests / private mode.
        }
    }
    const memory = memoryStore.get(hash);
    return memory ? normalizeTextureRecord(memory) : null;
}

/**
 * List texture entries.
 * @returns {Promise<*>}
 */
export async function listTextureEntries() {
    let rows = [];
    if (hasIndexedDb()) {
        try {
            rows = await idbList();
        } catch {
            rows = [];
        }
    }
    if (!rows.length && memoryStore.size) {
        rows = [...memoryStore.values()];
    }
    return rows
        .map(normalizeTextureRecord)
        .filter(Boolean)
        .sort((a, b) => String(b.lastUsedAt).localeCompare(String(a.lastUsedAt)));
}

/**
 * Touch texture entry.
 * @param {boolean} hash
 * @param {*} now
 * @returns {Promise<*|null>}
 */
export async function touchTextureEntry(hash, now = new Date().toISOString()) {
    const existing = await getTextureEntry(hash);
    if (!existing) return null;
    return saveTextureEntry({
        name: existing.name,
        mime: existing.mime,
        bytes: existing.bytes,
        now,
    });
}

/** Test helper: wipe the in-memory fallback store. */
export function clearMemoryTextureStore() {
    memoryStore.clear();
}
