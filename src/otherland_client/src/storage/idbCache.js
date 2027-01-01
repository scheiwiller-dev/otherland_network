import { createLogger } from '../utils/logger.js';

const log = createLogger('storage/idbCache');

// IndexedDB Cache Setup
const DB_NAME = 'KhetCache';
const STORE_NAME = 'assets';
const DB_VERSION = 3;

function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains('khets')) {
                db.createObjectStore('khets', { keyPath: 'id' });
            }
        };
    });
}

function withStore(mode, work) {
    return openDB().then((db) => new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], mode);
        const store = transaction.objectStore(STORE_NAME);
        let settled = false;
        const finish = (fn, value) => {
            if (settled) return;
            settled = true;
            fn(value);
        };
        try {
            work(store, finish, resolve, reject);
        } catch (error) {
            finish(reject, error);
        }
        transaction.oncomplete = () => db.close();
        transaction.onerror = () => {
            log.error('IndexedDB transaction failed:', transaction.error);
            db.close();
            finish(reject, transaction.error);
        };
        transaction.onabort = () => {
            db.close();
            finish(reject, transaction.error || new Error('IndexedDB transaction aborted'));
        };
    }));
}

/**
 * Return the KhetCache IndexedDB record for an id, or null.
 * @param {string} id Cache key, usually a khet id.
 * @returns {Promise<*|null>}
 * Side effect: Reads IndexedDB database KhetCache.
 */
export async function getFromCache(id) {
    return withStore('readonly', (store, finish, resolve, reject) => {
        const request = store.get(id);
        request.onsuccess = () => {
            const data = request.result ? request.result.data : null;
            resolve(data);
        };
        request.onerror = () => {
            log.error(`Error retrieving from cache for ID ${id}:`, request.error);
            reject(request.error);
        };
    });
}

/**
 * Store an asset record in KhetCache IndexedDB.
 * @param {string} id Cache key, usually a khet id.
 * @param {*} data Record to persist, including GLB bytes when present.
 * @returns {Promise<void>}
 * Side effect: Writes IndexedDB database KhetCache.
 */
export async function saveToCache(id, data) {
    return withStore('readwrite', (store, finish, resolve, reject) => {
        const request = store.put({ id, data });
        request.onsuccess = () => {
            resolve();
        };
        request.onerror = () => {
            log.error(`Error saving to cache for ID ${id}:`, request.error);
            reject(request.error);
        };
    });
}
