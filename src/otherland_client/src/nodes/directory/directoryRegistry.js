/** Persisted directory / registry selection for the Otherland client. */
import { isCanisterId } from '../canisterId.js';
import { CANISTER_IDS } from '../canisterIds.js';
import { DEFAULT_REGISTRY_NAME, setActiveRegistryName } from './registryDisplay.js';
import {
    ADMINISTRATOR_DIRECTORY_CAPABILITIES,
    MINIMAL_DIRECTORY_CAPABILITIES,
} from './openDirectory.js';

export const DIRECTORY_STORAGE_KEY = 'otherland.directories.v1';
export const BUILTIN_DIRECTORY_ID = 'otherland';

const listeners = new Set();

function emptyState() {
    return {
        activeCanisterId: '',
        custom: [],
    };
}

function storageOrDefault(storage) {
    if (storage) return storage;
    try {
        return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
        return null;
    }
}

function builtinCanisterId() {
    return String(CANISTER_IDS.ADMINISTRATOR || '').trim();
}

function normalizeCustomEntry(entry) {
    const canisterId = String(entry?.canisterId || '').trim();
    if (!isCanisterId(canisterId)) return null;
    const label = String(entry?.label || '').trim();
    const name = String(entry?.name || label || '').trim();
    return {
        canisterId,
        label,
        name: name || label || canisterId,
        description: String(entry?.description || '').trim(),
        capabilities: entry?.capabilities && typeof entry.capabilities === 'object'
            ? {
                provisioning: Boolean(entry.capabilities.provisioning),
                wasmRegistry: Boolean(entry.capabilities.wasmRegistry),
                adminManagement: Boolean(entry.capabilities.adminManagement),
            }
            : { ...MINIMAL_DIRECTORY_CAPABILITIES },
        standard: entry?.standard !== false,
    };
}

/**
 * Read directory state.
 * @param {*} storage
 * @returns {object}
 */
export function readDirectoryState(storage) {
    const store = storageOrDefault(storage);
    if (!store || typeof store.getItem !== 'function') return emptyState();
    try {
        const raw = store.getItem(DIRECTORY_STORAGE_KEY);
        if (!raw) return emptyState();
        const parsed = JSON.parse(raw);
        const custom = Array.isArray(parsed?.custom)
            ? parsed.custom.map(normalizeCustomEntry).filter(Boolean)
            : [];
        const activeCanisterId = String(parsed?.activeCanisterId || '').trim();
        return { activeCanisterId, custom };
    } catch {
        return emptyState();
    }
}

/**
 * Write directory state.
 * @param {object} state
 * @param {*} storage
 * @returns {*}
 */
export function writeDirectoryState(state, storage) {
    const store = storageOrDefault(storage);
    const next = {
        activeCanisterId: String(state?.activeCanisterId || '').trim(),
        custom: Array.isArray(state?.custom)
            ? state.custom.map(normalizeCustomEntry).filter(Boolean)
            : [],
    };
    if (store && typeof store.setItem === 'function') {
        store.setItem(DIRECTORY_STORAGE_KEY, JSON.stringify(next));
    }
    return next;
}

/**
 * Builtin directory.
 * @returns {object}
 */
export function builtinDirectory() {
    return {
        id: BUILTIN_DIRECTORY_ID,
        canisterId: builtinCanisterId(),
        label: DEFAULT_REGISTRY_NAME,
        name: DEFAULT_REGISTRY_NAME,
        description: 'Official Otherland Network directory.',
        builtIn: true,
        capabilities: { ...ADMINISTRATOR_DIRECTORY_CAPABILITIES },
        standard: true,
    };
}

/**
 * List directories.
 * @param {*} storage
 * @returns {Array}
 */
export function listDirectories(storage) {
    const state = readDirectoryState(storage);
    return [builtinDirectory(), ...state.custom.map((entry) => ({
        ...entry,
        id: entry.canisterId,
        builtIn: false,
    }))];
}

/**
 * Return active directory.
 * @param {*} storage
 * @returns {*}
 */
export function getActiveDirectory(storage) {
    const directories = listDirectories(storage);
    const state = readDirectoryState(storage);
    const wanted = state.activeCanisterId;
    if (wanted) {
        const match = directories.find((entry) => entry.canisterId === wanted);
        if (match) return match;
    }
    return directories[0];
}

/**
 * Return whether builtin directory active.
 * @param {*} storage
 * @returns {boolean}
 */
export function isBuiltinDirectoryActive(storage) {
    return Boolean(getActiveDirectory(storage)?.builtIn);
}

/**
 * Active directory canister id.
 * @param {*} storage
 * @returns {*}
 */
export function activeDirectoryCanisterId(storage) {
    return getActiveDirectory(storage)?.canisterId || builtinCanisterId();
}

/**
 * Active directory capabilities.
 * @param {*} storage
 * @returns {*}
 */
export function activeDirectoryCapabilities(storage) {
    return getActiveDirectory(storage)?.capabilities || { ...MINIMAL_DIRECTORY_CAPABILITIES };
}

function emitChange(storage) {
    const active = getActiveDirectory(storage);
    setActiveRegistryName(active?.label || active?.name || DEFAULT_REGISTRY_NAME);
    for (const listener of listeners) {
        try { listener(active); } catch { /* ignore listener errors */ }
    }
}

/**
 * On active directory change.
 * @param {*} listener
 * @returns {*}
 */
export function onActiveDirectoryChange(listener) {
    if (typeof listener === 'function') listeners.add(listener);
    return () => listeners.delete(listener);
}

/**
 * Restore active directory.
 * @param {*} storage
 * @returns {*}
 */
export function restoreActiveDirectory(storage) {
    emitChange(storage);
    return getActiveDirectory(storage);
}

/**
 * Set active directory.
 * @param {boolean} canisterId
 * @param {*} storage
 * @returns {*}
 */
export function setActiveDirectory(canisterId, storage) {
    const directories = listDirectories(storage);
    const builtin = directories[0];
    const wanted = String(canisterId || '').trim();
    const match = directories.find((entry) => (
        entry.canisterId === wanted || entry.id === wanted
    )) || builtin;
    const state = readDirectoryState(storage);
    writeDirectoryState({
        ...state,
        activeCanisterId: match.builtIn ? '' : match.canisterId,
    }, storage);
    emitChange(storage);
    return getActiveDirectory(storage);
}

/**
 * Add custom directory.
 * @param {object} options Fields: canisterId, label, name, description, capabilities, standard.
 * @param {*} storage
 * @returns {void}
 */
export function addCustomDirectory({ canisterId, label = '', name = '', description = '', capabilities, standard = true } = {}, storage) {
    const id = String(canisterId || '').trim();
    if (!isCanisterId(id)) {
        return { ok: false, error: 'Enter a valid ICP canister ID.' };
    }
    const builtinId = builtinCanisterId();
    if (builtinId && id === builtinId) {
        return { ok: false, error: 'That canister is already the built-in Otherland directory.' };
    }
    const state = readDirectoryState(storage);
    if (state.custom.some((entry) => entry.canisterId === id)) {
        return { ok: false, error: 'That directory is already in the list.' };
    }
    const entry = normalizeCustomEntry({
        canisterId: id,
        label,
        name: name || label,
        description,
        capabilities,
        standard,
    });
    writeDirectoryState({
        ...state,
        custom: [...state.custom, entry],
    }, storage);
    emitChange(storage);
    return { ok: true, directory: entry };
}

/**
 * Update custom directory.
 * @param {boolean} canisterId
 * @param {*} patch
 * @param {*} storage
 * @returns {void}
 */
export function updateCustomDirectory(canisterId, patch = {}, storage) {
    const id = String(canisterId || '').trim();
    const state = readDirectoryState(storage);
    const custom = state.custom.map((entry) => (
        entry.canisterId === id ? normalizeCustomEntry({ ...entry, ...patch, canisterId: id }) : entry
    )).filter(Boolean);
    writeDirectoryState({ ...state, custom }, storage);
    emitChange(storage);
    return getActiveDirectory(storage);
}

/**
 * Remove custom directory.
 * @param {boolean} canisterId
 * @param {*} storage
 * @returns {object}
 */
export function removeCustomDirectory(canisterId, storage) {
    const id = String(canisterId || '').trim();
    const builtinId = builtinCanisterId();
    if (!id || id === builtinId || id === BUILTIN_DIRECTORY_ID) {
        return { ok: false, error: 'The built-in Otherland directory cannot be removed.' };
    }
    const state = readDirectoryState(storage);
    const custom = state.custom.filter((entry) => entry.canisterId !== id);
    const activeCanisterId = state.activeCanisterId === id ? '' : state.activeCanisterId;
    writeDirectoryState({ activeCanisterId, custom }, storage);
    emitChange(storage);
    return { ok: true };
}
