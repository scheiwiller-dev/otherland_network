import { beforeEach, describe, expect, it, vi } from 'vitest';
import { khronosSource, resetKhronosCache } from './khronos.js';
import { polyhavenSource, resetPolyhavenCache } from './polyhaven.js';
import { polypizzaSource } from './polypizza.js';
import {
    getSourceApiKey,
    getSourceProvider,
    listSourceProviders,
    removeSourceApiKey,
    setSourceApiKey,
} from './registry.js';
import { SOURCE_MESSAGES } from './http.js';

const GLB = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]);

function jsonResponse(data, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => data,
    };
}

function bytesResponse(bytes, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: () => null },
        arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    };
}

function memoryStorage(seed = {}) {
    const data = { ...seed };
    return {
        getItem: (key) => (key in data ? data[key] : null),
        setItem: (key, value) => { data[key] = String(value); },
        removeItem: (key) => { delete data[key]; },
    };
}

beforeEach(() => {
    resetKhronosCache();
    resetPolyhavenCache();
});

describe('source registry and API keys', () => {
    it('lists the built-in providers and stores keys locally', () => {
        expect(listSourceProviders().map((provider) => provider.id)).toEqual(['khronos', 'polyhaven', 'polypizza']);
        expect(getSourceProvider('khronos').requiresApiKey).toBe(false);
        expect(getSourceProvider('polypizza').requiresApiKey).toBe(true);

        const storage = memoryStorage();
        expect(getSourceProvider('polypizza').isConfigured(storage)).toBe(false);
        setSourceApiKey('polypizza', '  pizza-key  ', storage);
        expect(getSourceApiKey('polypizza', storage)).toBe('pizza-key');
        expect(getSourceProvider('polypizza').isConfigured(storage)).toBe(true);
        removeSourceApiKey('polypizza', storage);
        expect(getSourceApiKey('polypizza', storage)).toBe('');
    });
});

describe('Khronos sample assets', () => {
    it('searches the sample index and downloads a GLB variant', async () => {
        const fetchImpl = vi.fn(async (url) => {
            if (String(url).endsWith('model-index.json')) {
                return jsonResponse([
                    {
                        label: 'Box',
                        name: 'Box',
                        screenshot: 'screenshot/screenshot.png',
                        tags: ['core'],
                        variants: { 'glTF-Binary': 'Box.glb', glTF: 'Box.gltf' },
                    },
                    {
                        label: 'Avocado',
                        name: 'Avocado',
                        screenshot: 'screenshot/screenshot.jpg',
                        tags: ['core'],
                        variants: { 'glTF-Binary': 'Avocado.glb' },
                    },
                ]);
            }
            return bytesResponse(GLB);
        });

        const items = await khronosSource.search('box', { fetchImpl });
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({
            id: 'Box',
            name: 'Box',
            license: 'Khronos sample asset',
        });
        expect(items[0].thumbnail).toMatch(/Models\/Box\/screenshot\/screenshot\.png$/);

        const downloaded = await khronosSource.fetchModel(items[0], { fetchImpl });
        expect(downloaded.files[0].name).toBe('Box.glb');
        expect(Array.from(downloaded.files[0].bytes)).toEqual(Array.from(GLB));
        expect(fetchImpl.mock.calls.some(([url]) => String(url).includes('/Box/glTF-Binary/Box.glb'))).toBe(true);
    });

    it('reports a failed Khronos index fetch', async () => {
        const fetchImpl = vi.fn(async () => jsonResponse({}, 503));
        await expect(khronosSource.search('box', { fetchImpl })).rejects.toMatchObject({
            message: SOURCE_MESSAGES.http(503),
        });
    });
});

describe('Poly Haven models', () => {
    it('filters CC0 models and downloads the lowest-resolution glTF pack', async () => {
        const fetchImpl = vi.fn(async (url) => {
            const href = String(url);
            if (href.includes('/assets?t=models')) {
                return jsonResponse({
                    ArmChair_01: {
                        name: 'Arm Chair 01',
                        tags: ['chair', 'furniture'],
                        thumbnail_url: 'https://cdn.polyhaven.com/asset_img/thumbs/ArmChair_01.png',
                    },
                    Boulder_01: {
                        name: 'Boulder 01',
                        tags: ['rock'],
                        thumbnail_url: 'https://cdn.polyhaven.com/asset_img/thumbs/Boulder_01.png',
                    },
                });
            }
            if (href.endsWith('/files/ArmChair_01')) {
                return jsonResponse({
                    gltf: {
                        '4k': { gltf: { url: 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/4k/ArmChair_01/ArmChair_01_4k.gltf', include: {} } },
                        '1k': {
                            gltf: {
                                url: 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/ArmChair_01/ArmChair_01_1k.gltf',
                                include: {
                                    'ArmChair_01.bin': { url: 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/ArmChair_01/ArmChair_01.bin' },
                                },
                            },
                        },
                    },
                });
            }
            return bytesResponse(GLB);
        });

        const items = await polyhavenSource.search('chair', { fetchImpl });
        expect(items.map((item) => item.id)).toEqual(['ArmChair_01']);
        expect(items[0].license).toBe('CC0');

        const downloaded = await polyhavenSource.fetchModel(items[0], { fetchImpl });
        expect(downloaded.files.map((file) => file.name)).toEqual(['ArmChair_01_1k.gltf', 'ArmChair_01.bin']);
        expect(fetchImpl.mock.calls.some(([url]) => String(url).includes('/1k/'))).toBe(true);
        expect(fetchImpl.mock.calls.some(([url]) => String(url).includes('/4k/'))).toBe(false);
    });
});

describe('Poly Pizza', () => {
    it('requires a local API key and sends x-auth-token on search and download', async () => {
        const storage = memoryStorage();
        await expect(polypizzaSource.search('tree', { storage, fetchImpl: vi.fn() }))
            .rejects.toMatchObject({ message: SOURCE_MESSAGES.missingKey });

        setSourceApiKey('polypizza', 'pizza-key', storage);
        const fetchImpl = vi.fn(async (url, options) => {
            expect(options.headers['x-auth-token']).toBe('pizza-key');
            if (String(url).includes('/search/tree')) {
                return jsonResponse({
                    results: [{
                        ID: 'abc',
                        Title: 'Oak Tree',
                        Thumbnail: 'https://static.poly.pizza/oak.webp',
                        Download: 'https://static.poly.pizza/oak.glb',
                        Licence: 'CC0 1.0',
                        Tags: ['nature'],
                        Attribution: 'Oak Tree by Quaternius',
                    }],
                });
            }
            return bytesResponse(GLB);
        });

        const items = await polypizzaSource.search('tree', { fetchImpl, storage });
        expect(items[0]).toMatchObject({
            id: 'abc',
            name: 'Oak Tree',
            license: 'CC0 1.0',
        });
        const downloaded = await polypizzaSource.fetchModel(items[0], { fetchImpl, storage });
        expect(downloaded.files[0].name).toBe('oak.glb');
        expect(Array.from(downloaded.files[0].bytes)).toEqual(Array.from(GLB));
    });

    it('asks for a search term and reports HTTP failures', async () => {
        const storage = memoryStorage();
        setSourceApiKey('polypizza', 'pizza-key', storage);
        await expect(polypizzaSource.search('  ', { storage, fetchImpl: vi.fn() }))
            .rejects.toMatchObject({ message: SOURCE_MESSAGES.needQuery });

        const fetchImpl = vi.fn(async () => jsonResponse({}, 401));
        await expect(polypizzaSource.search('tree', { storage, fetchImpl }))
            .rejects.toMatchObject({ message: SOURCE_MESSAGES.http(401) });
    });
});
