import { beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { looksLikeGlb } from '../model.js';
import { toArrayBuffer } from '../bytes.js';
import { computeSHA256 } from '../../utils/sha256.js';
import { assembleKhet } from '../../khet/record.js';
import {
    STARTER_CATEGORIES,
    STARTER_ITEMS,
    buildStarterObject,
    filterStarterItems,
    getStarterItem,
} from './catalog.js';
import {
    clearStarterGlbCache,
    getStarterGlb,
    getStarterGlbBytes,
} from './export.js';
import { disposeStarterObject, measureStarterObject } from './mesh.js';
import { listQuickLibraryRows, QUICK_LIBRARY_MINE, QUICK_LIBRARY_STARTER } from './quickLibrary.js';

function parseGlb(bytes) {
    const loader = new GLTFLoader();
    return new Promise((resolve, reject) => {
        loader.parse(toArrayBuffer(bytes), '', resolve, reject);
    });
}

describe('Starter Kit catalogue', () => {
    it('lists every requested category and a stable unique id for each item', () => {
        const labels = STARTER_CATEGORIES.map((category) => category.label);
        expect(labels).toEqual([
            'All',
            'Floors & Stairs',
            'Walls & Openings',
            'Roofs',
            'Primitives',
            'Furniture & Props',
            'Nature',
        ]);
        const ids = STARTER_ITEMS.map((item) => item.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(STARTER_ITEMS.length).toBeGreaterThanOrEqual(38);
        for (const item of STARTER_ITEMS) {
            expect(item.name).toBeTruthy();
            expect(item.category).toBeTruthy();
            expect(item.tags.length).toBeGreaterThan(0);
            expect(item.dimensions).toMatch(/m/);
            expect(['box', 'trimesh', 'sphere', 'none']).toContain(item.colliderMode);
            expect(typeof item.generate).toBe('function');
        }
        expect(getStarterItem('wall-doorway-4x3').colliderMode).toBe('trimesh');
        expect(getStarterItem('straight-stairs').colliderMode).toBe('trimesh');
        expect(getStarterItem('low-rise-stairs').colliderMode).toBe('trimesh');
        expect(getStarterItem('low-rise-ramp').colliderMode).toBe('trimesh');
        expect(getStarterItem('archway-4x3').colliderMode).toBe('trimesh');
        expect(getStarterItem('solid-wall-4x3').colliderMode).toBe('box');
    });

    it('filters by category and search text', () => {
        const walls = filterStarterItems(STARTER_ITEMS, { category: 'walls' });
        expect(walls.length).toBeGreaterThan(4);
        expect(walls.every((item) => item.category === 'walls')).toBe(true);
        const stairs = filterStarterItems(STARTER_ITEMS, { query: 'stairs' });
        expect(stairs.map((item) => item.id)).toContain('straight-stairs');
        const none = filterStarterItems(STARTER_ITEMS, { query: 'zzzz-not-a-block' });
        expect(none).toEqual([]);
    });
});

describe('Starter Kit geometry', () => {
    it('builds every item with UVs, bottom-center bounds, and a GLB export', async () => {
        for (const item of STARTER_ITEMS) {
            const object = buildStarterObject(item.id);
            const stats = measureStarterObject(object);
            expect(stats.meshCount, item.id).toBeGreaterThan(0);
            expect(stats.triangleCount, item.id).toBeGreaterThan(0);
            expect(stats.missingUv, item.id).toBe(0);
            expect(stats.invalidUv, item.id).toBe(0);
            expect(stats.minY, item.id).toBeGreaterThan(-0.02);
            expect(stats.minY, item.id).toBeLessThan(0.02);
            expect(Math.abs(stats.centerX), item.id).toBeLessThan(0.05);
            expect(Math.abs(stats.centerZ), item.id).toBeLessThan(0.05);
            expect(stats.size.x, item.id).toBeGreaterThan(0);
            expect(stats.size.y, item.id).toBeGreaterThan(0);
            expect(stats.size.z, item.id).toBeGreaterThan(0);
            disposeStarterObject(object);
        }
    }, 30000);

    it('keeps doorway, window, and arch openings empty through the middle', () => {
        for (const id of ['wall-doorway-4x3', 'archway-4x3']) {
            const object = buildStarterObject(id);
            object.updateMatrixWorld(true);
            const raycaster = new THREE.Raycaster(
                new THREE.Vector3(0, 1.1, 2),
                new THREE.Vector3(0, 0, -1),
            );
            const hits = raycaster.intersectObject(object, true);
            expect(hits.length, id).toBe(0);
            disposeStarterObject(object);
        }
    });
});

describe('Starter Kit GLB cache', () => {
    beforeEach(() => {
        clearStarterGlbCache();
    });

    it('exports deterministic cached GLB bytes for repeated placement', async () => {
        const first = await getStarterGlb('primitive-cube');
        const second = await getStarterGlb('primitive-cube');
        expect(looksLikeGlb(first.bytes)).toBe(true);
        expect(second.bytes).toBe(first.bytes);
        expect(await computeSHA256(first.bytes)).toBe(await computeSHA256(second.bytes));

        clearStarterGlbCache();
        const regenerated = await getStarterGlbBytes('primitive-cube');
        expect(looksLikeGlb(regenerated)).toBe(true);
        expect(await computeSHA256(regenerated)).toBe(await computeSHA256(first.bytes));

        const gltf = await parseGlb(first.bytes);
        const stats = measureStarterObject(gltf.scene);
        expect(stats.meshCount).toBeGreaterThan(0);
        expect(stats.missingUv).toBe(0);
        expect(first.colliderMode).toBe('box');
    });

    it('exports a walk-through doorway as trimesh GLB', async () => {
        const record = await getStarterGlb('wall-doorway-4x3');
        expect(record.colliderMode).toBe('trimesh');
        expect(looksLikeGlb(record.bytes)).toBe(true);
        const gltf = await parseGlb(record.bytes);
        const stats = measureStarterObject(gltf.scene);
        expect(stats.minY).toBeGreaterThan(-0.05);
        expect(stats.triangleCount).toBeGreaterThan(12);
    });
});

describe('Starter Kit library integration helpers', () => {
    it('lists Quick Library rows for My Library and Starter Kit filters', () => {
        const mine = listQuickLibraryRows({
            source: QUICK_LIBRARY_MINE,
            libraryEntries: [
                { id: 'lib_1', name: 'Oak Chair', source: 'file', folder: 'Seating', tags: ['chair'] },
                { id: 'lib_2', name: 'Remote Lamp', source: 'url', folder: '', tags: [] },
            ],
            query: 'chair',
        });
        expect(mine).toEqual([
            { id: 'lib_1', kind: QUICK_LIBRARY_MINE, label: 'Oak Chair (File)', detail: 'Seating' },
        ]);

        const starter = listQuickLibraryRows({
            source: QUICK_LIBRARY_STARTER,
            query: 'door',
            category: 'walls',
        });
        expect(starter.some((row) => row.id === 'wall-doorway-4x3')).toBe(true);
        expect(starter.every((row) => row.kind === QUICK_LIBRARY_STARTER)).toBe(true);
    });

    it('stores the suggested collider mode on a placed khet record', () => {
        const khet = assembleKhet({
            khetId: 'khet-door',
            khetType: 'SceneObject',
            gltfData: new Uint8Array([1, 2, 3, 4]),
            hash: 'abc',
            position: [0, 0, 0],
            scale: [1, 1, 1],
            originalSize: [4, 3, 0.25],
            colliderMode: 'trimesh',
        });
        expect(khet.colliderMode).toBe('trimesh');
    });
});
