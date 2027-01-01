import { describe, expect, it } from 'vitest';
import {
    BACKUP_FORMAT,
    BACKUP_MESSAGES,
    BACKUP_VERSION,
    buildLibraryBackup,
    importLibraryBackup,
    parseBackupText,
    validateBackupBundle,
} from './backup.js';

const GLB = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]);

function memoryLibrary(seed = []) {
    const entries = new Map();
    const blobs = new Map();
    for (const item of seed) {
        entries.set(item.entry.id, { ...item.entry });
        if (item.bytes) blobs.set(item.entry.id, item.bytes);
    }
    return {
        entries,
        blobs,
        listEntries: async () => [...entries.values()],
        getEntry: async (id) => entries.get(id) || null,
        getBytes: async (id) => blobs.get(id) || null,
        saveEntry: async (entry, bytes) => {
            entries.set(entry.id, { ...entry });
            if (bytes) blobs.set(entry.id, bytes);
        },
    };
}

function memoryTreehouse(localKhets = {}, cache = {}) {
    const khets = { ...localKhets };
    const store = { ...cache };
    return {
        khets,
        store,
        loadKhets: () => ({ ...khets }),
        saveKhets: (next) => {
            for (const key of Object.keys(khets)) delete khets[key];
            Object.assign(khets, next);
        },
        readCache: async (id) => store[id] || null,
        writeCache: async (id, value) => {
            store[id] = value;
        },
    };
}

describe('library backup validation', () => {
    it('rejects files that are not Otherland backups', () => {
        expect(parseBackupText('not json').message).toBe(BACKUP_MESSAGES.invalid);
        expect(validateBackupBundle({ format: 'other', version: 1, entries: [] }).ok).toBe(false);
        expect(validateBackupBundle({
            format: BACKUP_FORMAT,
            version: BACKUP_VERSION,
            entries: [],
        }).message).toBe(BACKUP_MESSAGES.empty);
    });
});

describe('library backup round-trip', () => {
    it('exports and restores Library GLB bytes, folders, and tags', async () => {
        const source = memoryLibrary([{
            entry: {
                id: 'lib_chair',
                name: 'Chair',
                source: 'file',
                filename: 'chair.glb',
                url: null,
                mime: 'model/gltf-binary',
                byteSize: GLB.byteLength,
                folder: 'Furniture',
                tags: ['wood'],
                createdAt: '2026-09-27T00:00:00.000Z',
                updatedAt: '2026-09-27T00:00:00.000Z',
            },
            bytes: GLB,
        }]);
        const treehouse = memoryTreehouse(
            { k1: { khetId: 'k1', khetType: 'SceneObject' } },
            { k1: { khetId: 'k1', gltfData: GLB } },
        );

        const bundle = await buildLibraryBackup({
            listEntries: source.listEntries,
            getBytes: source.getBytes,
            loadKhets: treehouse.loadKhets,
            readCache: treehouse.readCache,
            now: '2026-09-27T03:00:00.000Z',
        });
        expect(bundle.format).toBe(BACKUP_FORMAT);
        expect(bundle.entries).toHaveLength(1);
        expect(bundle.entries[0].folder).toBe('Furniture');
        expect(bundle.treehouse.localKhets.k1.khetType).toBe('SceneObject');
        expect(typeof bundle.treehouse.blobs.k1).toBe('string');

        const parsed = parseBackupText(JSON.stringify(bundle));
        expect(parsed.ok).toBe(true);

        const dest = memoryLibrary();
        const destTreehouse = memoryTreehouse();
        const result = await importLibraryBackup(parsed.bundle, {
            getEntry: dest.getEntry,
            saveEntry: dest.saveEntry,
            loadKhets: destTreehouse.loadKhets,
            saveKhets: destTreehouse.saveKhets,
            readCache: destTreehouse.readCache,
            writeCache: destTreehouse.writeCache,
        });
        expect(result).toMatchObject({ ok: true, imported: 1, skipped: 0, treehouseImported: 1 });
        expect(dest.entries.get('lib_chair')).toMatchObject({
            name: 'Chair',
            folder: 'Furniture',
            tags: ['wood'],
        });
        expect(Array.from(dest.blobs.get('lib_chair'))).toEqual(Array.from(GLB));
        expect(destTreehouse.khets.k1.khetType).toBe('SceneObject');
        expect(Array.from(destTreehouse.store.k1.gltfData)).toEqual(Array.from(GLB));
    });

    it('skips or replaces duplicate Library ids', async () => {
        const dest = memoryLibrary([{
            entry: {
                id: 'lib_chair',
                name: 'Old chair',
                source: 'file',
                filename: 'chair.glb',
                folder: '',
                tags: [],
            },
            bytes: GLB,
        }]);
        const bundle = {
            format: BACKUP_FORMAT,
            version: BACKUP_VERSION,
            entries: [{
                id: 'lib_chair',
                name: 'New chair',
                source: 'file',
                filename: 'chair.glb',
                folder: 'Furniture',
                tags: ['oak'],
                bytesBase64: btoa(String.fromCharCode(...GLB)),
            }],
        };

        const skipped = await importLibraryBackup(bundle, {
            getEntry: dest.getEntry,
            saveEntry: dest.saveEntry,
            confirmDuplicate: async () => false,
            loadKhets: () => ({}),
            saveKhets: () => {},
        });
        expect(skipped).toMatchObject({ ok: true, imported: 0, skipped: 1 });
        expect(dest.entries.get('lib_chair').name).toBe('Old chair');

        const replaced = await importLibraryBackup(bundle, {
            getEntry: dest.getEntry,
            saveEntry: dest.saveEntry,
            confirmDuplicate: async () => true,
            loadKhets: () => ({}),
            saveKhets: () => {},
        });
        expect(replaced).toMatchObject({ ok: true, imported: 1, skipped: 0 });
        expect(dest.entries.get('lib_chair')).toMatchObject({
            name: 'New chair',
            folder: 'Furniture',
            tags: ['oak'],
        });
    });
});
