import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../canisterIds.js', () => ({
    CANISTER_IDS: {
        ADMINISTRATOR: 'rrkah-fqaaa-aaaaa-aaaaq-cai',
        USER_NODE: '',
        OTHERLAND_CLIENT: '',
    },
}));

import {
    addCustomDirectory,
    getActiveDirectory,
    isBuiltinDirectoryActive,
    listDirectories,
    readDirectoryState,
    removeCustomDirectory,
    setActiveDirectory,
    DIRECTORY_STORAGE_KEY,
} from './directoryRegistry.js';
import { getActiveRegistryName, setActiveRegistryName, DEFAULT_REGISTRY_NAME } from './registryDisplay.js';

function memoryStorage(initial = {}) {
    const data = { ...initial };
    return {
        getItem: (key) => (Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null),
        setItem: (key, value) => { data[key] = String(value); },
        removeItem: (key) => { delete data[key]; },
    };
}

describe('custom directory persistence and switching', () => {
    let storage;

    beforeEach(() => {
        storage = memoryStorage();
        setActiveRegistryName(DEFAULT_REGISTRY_NAME);
    });

    afterEach(() => {
        setActiveRegistryName(DEFAULT_REGISTRY_NAME);
    });

    it('starts on the built-in Otherland directory', () => {
        const active = getActiveDirectory(storage);
        expect(active.builtIn).toBe(true);
        expect(active.name).toBe('Otherland');
        expect(isBuiltinDirectoryActive(storage)).toBe(true);
        expect(listDirectories(storage)).toHaveLength(1);
    });

    it('adds a custom directory, persists it, and can switch to it', () => {
        const added = addCustomDirectory({
            canisterId: 'ryjl3-tyaaa-aaaaa-aaaba-cai',
            label: 'North Hub',
            name: 'North Hub',
            description: 'Community directory',
            capabilities: { provisioning: false, wasmRegistry: false, adminManagement: false },
        }, storage);
        expect(added.ok).toBe(true);
        expect(readDirectoryState(storage).custom).toHaveLength(1);
        expect(storage.getItem(DIRECTORY_STORAGE_KEY)).toMatch(/North Hub/);

        const active = setActiveDirectory('ryjl3-tyaaa-aaaaa-aaaba-cai', storage);
        expect(active.builtIn).toBe(false);
        expect(active.name).toBe('North Hub');
        expect(getActiveRegistryName()).toBe('North Hub');
        expect(isBuiltinDirectoryActive(storage)).toBe(false);

        const reloaded = getActiveDirectory(storage);
        expect(reloaded.label || reloaded.name).toBe('North Hub');
    });

    it('refuses to remove the built-in directory and restores Otherland after removing a custom one', () => {
        addCustomDirectory({
            canisterId: 'ryjl3-tyaaa-aaaaa-aaaba-cai',
            label: 'North Hub',
        }, storage);
        setActiveDirectory('ryjl3-tyaaa-aaaaa-aaaba-cai', storage);

        expect(removeCustomDirectory('otherland', storage).ok).toBe(false);
        expect(removeCustomDirectory('rrkah-fqaaa-aaaaa-aaaaq-cai', storage).ok).toBe(false);

        expect(removeCustomDirectory('ryjl3-tyaaa-aaaaa-aaaba-cai', storage).ok).toBe(true);
        expect(getActiveDirectory(storage).builtIn).toBe(true);
        expect(getActiveRegistryName()).toBe('Otherland');
    });

    it('rejects invalid canister IDs and the built-in administrator ID', () => {
        expect(addCustomDirectory({ canisterId: 'not-a-canister' }, storage).ok).toBe(false);
        expect(addCustomDirectory({ canisterId: 'rrkah-fqaaa-aaaaa-aaaaq-cai' }, storage).ok).toBe(false);
    });
});
