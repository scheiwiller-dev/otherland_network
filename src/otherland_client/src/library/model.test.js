import { describe, expect, it } from 'vitest';
import {
    LIBRARY_MAX_BYTES,
    LIBRARY_MESSAGES,
    buildFileEntry,
    buildUrlEntry,
    classifyFetchFailure,
    createLibraryId,
    decodeDataUrl,
    entrySourceLine,
    filterLibraryEntries,
    formatByteSize,
    formatStorageUsage,
    formatTags,
    httpStatusMessage,
    isConvertibleUploadName,
    isGlbFileName,
    legacyObjectsToRecords,
    listLibraryFolders,
    looksLikeGlb,
    messageForLoadFailure,
    nameFromUrl,
    normalizeLibraryEntry,
    renameEntry,
    sanitizeFolder,
    sanitizeName,
    sanitizeTags,
    sortLibraryEntries,
    sourceLabel,
    storageFailureMessage,
    summarizeLibraryStorage,
    updateEntryMeta,
    validateRemoteUrl,
    validateUploadFile,
} from './model.js';

const GLB_MAGIC = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]);

describe('library names and files', () => {
    it('accepts convertible 3D uploads under the size cap and rejects other formats', () => {
        expect(validateUploadFile({ name: 'Box.GLB', size: LIBRARY_MAX_BYTES })).toEqual({ ok: true });
        expect(validateUploadFile({ name: 'mesh.gltf', size: 10 })).toEqual({ ok: true });
        expect(validateUploadFile({ name: 'mesh.obj', size: 10 }).ok).toBe(true);
        expect(validateUploadFile({ name: 'mesh.fbx', size: 10 }).ok).toBe(true);
        expect(validateUploadFile({ name: 'notes.txt', size: 10 }).message).toBe(LIBRARY_MESSAGES.notGlb);
        expect(validateUploadFile({ name: 'big.glb', size: LIBRARY_MAX_BYTES + 1 }).message).toBe(LIBRARY_MESSAGES.tooLarge);
        expect(isGlbFileName(' folder/Avatar.glb ')).toBe(true);
        expect(isConvertibleUploadName('Chair.USDZ')).toBe(true);
        expect(isConvertibleUploadName('wood.mtl')).toBe(false);
    });

    it('recognizes the glTF binary magic', () => {
        expect(looksLikeGlb(GLB_MAGIC)).toBe(true);
        expect(looksLikeGlb(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toBe(false);
        expect(looksLikeGlb(new Uint8Array(4))).toBe(false);
    });

    it('builds a file entry and renames it', () => {
        const entry = buildFileEntry({
            id: 'lib_1',
            filename: 'Box.glb',
            name: '  Lobby   chair  ',
            byteSize: 2048,
            now: '2026-09-27T00:00:00.000Z',
        });
        expect(entry).toMatchObject({
            name: 'Lobby chair',
            source: 'file',
            filename: 'Box.glb',
            url: null,
            byteSize: 2048,
            folder: '',
            tags: [],
        });
        expect(sanitizeName('   ')).toBe('');
        expect(renameEntry(entry, '   ', '2026-09-27T01:00:00.000Z').ok).toBe(false);
        const renamed = renameEntry(entry, 'Chair', '2026-09-27T01:00:00.000Z');
        expect(renamed.entry.name).toBe('Chair');
        expect(renamed.entry.createdAt).toBe(entry.createdAt);
        expect(sourceLabel(entry)).toBe('File');
        expect(entrySourceLine(entry)).toBe('Box.glb');
    });

    it('formats sizes and sorts newest first', () => {
        expect(formatByteSize(null)).toBe('—');
        expect(formatByteSize(512)).toBe('512 B');
        expect(formatByteSize(1536)).toBe('1.5 KB');
        expect(formatByteSize(5 * 1024 * 1024)).toBe('5.0 MB');
        const sorted = sortLibraryEntries([
            { id: 'a', createdAt: '2026-01-01T00:00:00.000Z' },
            { id: 'b', createdAt: '2026-06-01T00:00:00.000Z' },
        ]);
        expect(sorted.map((entry) => entry.id)).toEqual(['b', 'a']);
    });

    it('creates a stable id shape from injected clock and random', () => {
        expect(createLibraryId(36, 0)).toBe('lib_10_0');
        expect(createLibraryId(36, 0.5)).toMatch(/^lib_10_[0-9a-z]+$/);
        expect(createLibraryId(36, 0.5)).not.toBe(createLibraryId(36, 0));
    });
});

describe('library URLs', () => {
    it('keeps http(s) links and rejects other protocols', () => {
        expect(validateRemoteUrl('  https://cdn.example.com/models/Box.glb?v=1 ').href)
            .toBe('https://cdn.example.com/models/Box.glb?v=1');
        expect(validateRemoteUrl('javascript:alert(1)').message).toBe(LIBRARY_MESSAGES.badProtocol);
        expect(validateRemoteUrl('not a url').message).toBe(LIBRARY_MESSAGES.invalidUrl);
        expect(validateRemoteUrl('   ').message).toBe(LIBRARY_MESSAGES.emptyUrl);
    });

    it('names a URL entry from the path when no name is given', () => {
        const entry = buildUrlEntry({
            id: 'lib_2',
            url: 'https://cdn.example.com/models/My%20Box.glb',
            name: '',
            now: '2026-09-27T00:00:00.000Z',
        });
        expect(nameFromUrl(entry.url)).toBe('My Box.glb');
        expect(entry.name).toBe('My Box.glb');
        expect(entry.source).toBe('url');
        expect(entry.byteSize).toBeNull();
        expect(sourceLabel(entry)).toBe('URL');
        expect(entrySourceLine(entry)).toBe(entry.url);
        expect(nameFromUrl('https://cdn.example.com/')).toBe('remote-model');
    });

    it('describes CORS and HTTP failures in the app', () => {
        expect(classifyFetchFailure(new TypeError('Failed to fetch'))).toBe('cors');
        expect(classifyFetchFailure({ name: 'NetworkError', message: 'Load failed' })).toBe('cors');
        expect(messageForLoadFailure('cors')).toMatch(/CORS/);
        expect(httpStatusMessage(404)).toMatch(/404/);
        expect(httpStatusMessage(404)).toMatch(/library/);
    });
});

describe('legacy localStorage records', () => {
    it('decodes a data URL into bytes and drops invalid rows', () => {
        const payload = btoa('glTF');
        const bytes = decodeDataUrl(`data:model/gltf-binary;base64,${payload}`);
        expect(Array.from(bytes)).toEqual(Array.from(new TextEncoder().encode('glTF')));
        expect(decodeDataUrl('data:text/plain,hello')).toEqual(new Uint8Array([104, 101, 108, 108, 111]));
        expect(decodeDataUrl('https://example.com/a.glb')).toBeNull();
        expect(decodeDataUrl('data:bad;base64,%%%')).toBeNull();

        const records = legacyObjectsToRecords([
            {
                id: 'khet_old',
                filename: 'Chair.glb',
                description: 'Chair',
                data: `data:application/octet-stream;base64,${payload}`,
                uploadedAt: '2026-01-02T00:00:00.000Z',
            },
            { filename: 'missing-id.glb' },
            null,
        ], '2026-09-27T00:00:00.000Z');
        expect(records).toHaveLength(1);
        expect(records[0].entry).toMatchObject({
            id: 'khet_old',
            name: 'Chair',
            source: 'file',
            byteSize: 4,
            createdAt: '2026-01-02T00:00:00.000Z',
        });
        expect(Array.from(records[0].bytes)).toEqual(Array.from(bytes));
    });
});

describe('folders, tags, and storage stats', () => {
    const entries = [
        { id: 'a', name: 'Lobby chair', folder: 'Furniture', tags: ['wood', 'seat'], filename: 'chair.glb', byteSize: 2048 },
        { id: 'b', name: 'Tree', folder: '', tags: ['plant'], filename: 'tree.glb', byteSize: 1024 },
        { id: 'c', name: 'Lamp', folder: 'Furniture', tags: ['light'], url: 'https://cdn.example/lamp.glb', byteSize: null },
    ];

    it('normalizes missing folder and tag fields on older entries', () => {
        expect(normalizeLibraryEntry({ id: 'old', name: 'Crate' })).toMatchObject({
            folder: '',
            tags: [],
        });
        expect(sanitizeFolder('  Lobby   props ')).toBe('Lobby props');
        expect(sanitizeTags(' Wood, wood,  seat ')).toEqual(['Wood', 'seat']);
        expect(formatTags(['wood', 'seat'])).toBe('wood, seat');
    });

    it('filters by search text and folder', () => {
        expect(filterLibraryEntries(entries, { query: 'wood' }).map((entry) => entry.id)).toEqual(['a']);
        expect(filterLibraryEntries(entries, { folder: 'Furniture' }).map((entry) => entry.id)).toEqual(['a', 'c']);
        expect(filterLibraryEntries(entries, { folder: '' }).map((entry) => entry.id)).toEqual(['b']);
        expect(filterLibraryEntries(entries, { query: 'lamp', folder: 'Furniture' }).map((entry) => entry.id)).toEqual(['c']);
        expect(listLibraryFolders(entries)).toEqual(['Furniture']);
        const updated = updateEntryMeta(entries[1], { folder: 'Plants', tags: 'green, outdoor' }, '2026-09-27T02:00:00.000Z');
        expect(updated.entry).toMatchObject({ folder: 'Plants', tags: ['green', 'outdoor'] });
    });

    it('summarizes local bytes and formats the usage readout', () => {
        const stats = summarizeLibraryStorage(entries, { quota: 1000, usage: 400 });
        expect(stats).toEqual({
            entryCount: 3,
            totalBytes: 3072,
            quotaBytes: 1000,
            usageBytes: 400,
        });
        expect(formatStorageUsage(stats)).toBe('3 items · 0.0 MB stored locally');
        expect(formatStorageUsage({ entryCount: 1, totalBytes: 2 * 1024 * 1024 })).toBe('1 item · 2.0 MB stored locally');
        expect(summarizeLibraryStorage([], null)).toEqual({
            entryCount: 0,
            totalBytes: 0,
            quotaBytes: null,
            usageBytes: null,
        });
    });
});

describe('storage failures', () => {
    it('names a full browser quota separately from other save errors', () => {
        expect(storageFailureMessage({ name: 'QuotaExceededError' })).toBe(LIBRARY_MESSAGES.storageFull);
        expect(storageFailureMessage(new Error('boom'))).toBe(LIBRARY_MESSAGES.storageFailed);
    });
});
