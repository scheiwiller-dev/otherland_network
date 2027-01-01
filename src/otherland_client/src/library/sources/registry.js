/**
 * Online 3D source registry.
 * Providers share search/fetchModel and keep optional API keys in localStorage.
 */
import { khronosSource, resetKhronosCache } from './khronos.js';
import { polyhavenSource, resetPolyhavenCache } from './polyhaven.js';
import { polypizzaSource } from './polypizza.js';
import { clearSourceApiKey, readSourceApiKey, writeSourceApiKey } from './keys.js';

const PROVIDERS = [khronosSource, polyhavenSource, polypizzaSource];

export function listSourceProviders() {
    return PROVIDERS.slice();
}

export function getSourceProvider(id) {
    return PROVIDERS.find((provider) => provider.id === id) || null;
}

export function getSourceApiKey(id, storage) {
    return readSourceApiKey(id, storage);
}

export function setSourceApiKey(id, value, storage) {
    writeSourceApiKey(id, value, storage);
}

export function removeSourceApiKey(id, storage) {
    clearSourceApiKey(id, storage);
}

export function resetSourceCaches() {
    resetKhronosCache();
    resetPolyhavenCache();
}

export { SourceError, SOURCE_MESSAGES } from './http.js';
