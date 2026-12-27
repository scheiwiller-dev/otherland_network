import { describe, expect, it } from 'vitest';
import {
    TREEHOUSE_HOSTING_KEY,
    loadTreehouseHosting,
    restoredHostingOpen,
    saveTreehouseHosting,
    treehouseHostingOpen,
} from './treehouseHosting.js';

function memoryStorage(initial = {}) {
    const data = { ...initial };
    return {
        getItem(key) {
            return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
        },
        setItem(key, value) {
            data[key] = String(value);
        },
        data,
    };
}

describe('TreeHouse hosting persistence', () => {
    it('defaults to closed and remembers open across sessions', () => {
        const storage = memoryStorage();
        expect(loadTreehouseHosting(storage)).toBe('closed');
        saveTreehouseHosting(true, storage);
        expect(storage.data[TREEHOUSE_HOSTING_KEY]).toBe('open');
        expect(treehouseHostingOpen(storage)).toBe(true);
        saveTreehouseHosting(false, storage);
        expect(treehouseHostingOpen(storage)).toBe(false);
    });

    it('auto-opens only when the stored setting is open', () => {
        expect(restoredHostingOpen({ stored: 'open', phase: 'live' })).toBe(true);
        expect(restoredHostingOpen({ stored: 'closed', phase: 'live' })).toBe(false);
        expect(restoredHostingOpen({ stored: 'open', phase: 'editing' })).toBe(true);
    });
});
