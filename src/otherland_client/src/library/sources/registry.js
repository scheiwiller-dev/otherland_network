/**
 * Online 3D source registry.
 * Providers share search/fetchModel and keep optional API keys in localStorage.
 */
import { khronosSource, resetKhronosCache } from './khronos.js';
import { polyhavenSource, resetPolyhavenCache } from './polyhaven.js';
import { polypizzaSource } from './polypizza.js';
import { clearSourceApiKey, readSourceApiKey, writeSourceApiKey } from './keys.js';

const PROVIDERS = [khronosSource, polyhavenSource, polypizzaSource];

/**
 * List source providers.
 * @returns {*}
 */
export function listSourceProviders() {
    return PROVIDERS.slice();
}

/**
 * Return source provider.
 * @param {string} id
 * @returns {*}
 */
export function getSourceProvider(id) {
    return PROVIDERS.find((provider) => provider.id === id) || null;
}

/**
 * Return source api key.
 * @param {string} id
 * @param {*} storage
 * @returns {*}
 */
export function getSourceApiKey(id, storage) {
    return readSourceApiKey(id, storage);
}

/**
 * Set source api key.
 * @param {string} id
 * @param {*} value
 * @param {*} storage
 * @returns {void}
 */
export function setSourceApiKey(id, value, storage) {
    writeSourceApiKey(id, value, storage);
}

/**
 * Remove source api key.
 * @param {string} id
 * @param {*} storage
 * @returns {void}
 */
export function removeSourceApiKey(id, storage) {
    clearSourceApiKey(id, storage);
}

/**
 * Reset source caches.
 * @returns {void}
 */
export function resetSourceCaches() {
    resetKhronosCache();
    resetPolyhavenCache();
}

export { SourceError, SOURCE_MESSAGES } from './http.js';
