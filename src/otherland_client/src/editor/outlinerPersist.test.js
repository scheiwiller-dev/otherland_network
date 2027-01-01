import { describe, expect, it, vi } from 'vitest';
import { loadTreehouseOutlinerFolders, saveTreehouseOutlinerFolders } from '../storage/treehouseStore.js';
import {
    applyLoadedSceneState,
    loadOutlinerStateForNode,
    persistKhetSceneMeta,
    persistOutlinerFolders,
} from './outlinerPersist.js';

vi.mock('../network/peermesh.js', () => ({
    online: { send: vi.fn() },
}));

function memoryStorage(initial = {}) {
    const data = { ...initial };
    return {
        getItem: (key) => (key in data ? data[key] : null),
        setItem: (key, value) => { data[key] = String(value); },
    };
}

describe('outliner persistence', () => {
    it('round-trips TreeHouse folders and treats a missing key as no folders', async () => {
        const storage = memoryStorage();
        expect(loadTreehouseOutlinerFolders(storage)).toEqual([]);
        saveTreehouseOutlinerFolders([
            { folderId: 'folder-1', name: 'Cozy Room', parentId: '', collapsed: false },
        ], storage);
        const loaded = await loadOutlinerStateForNode({ nodeType: 0, storage });
        expect(loaded.folders).toEqual([
            { folderId: 'folder-1', name: 'Cozy Room', parentId: '', collapsed: false },
        ]);
        const saved = await persistOutlinerFolders(loaded.folders, { nodeType: 0, storage });
        expect(saved.ok).toBe(true);
        expect(loadTreehouseOutlinerFolders(storage)[0].name).toBe('Cozy Room');
    });

    it('loads user_node folders and labels, defaulting when the node has none', async () => {
        const empty = await loadOutlinerStateForNode({
            nodeType: 2,
            getActor: async () => ({}),
        });
        expect(empty.folders).toEqual([]);
        expect(empty.sceneMeta).toEqual([]);

        const loaded = await loadOutlinerStateForNode({
            nodeType: 2,
            getActor: async () => ({
                getOutlinerFolders: async () => ([
                    { folderId: 'folder-1', name: 'Gallery', parentId: '', collapsed: true },
                ]),
                getKhetSceneMeta: async () => ([
                    { khetId: 'k1', customLabel: 'Pedestal', folderId: 'folder-1' },
                ]),
            }),
        });
        expect(loaded.folders[0].name).toBe('Gallery');
        const khets = { k1: { khetId: 'k1', khetType: 'SceneObject' } };
        applyLoadedSceneState(khets, loaded);
        expect(khets.k1.label).toBe('Pedestal');
        expect(khets.k1.folderId).toBe('folder-1');
    });

    it('saves user_node labels through setKhetSceneMeta', async () => {
        const actor = {
            setKhetSceneMeta: vi.fn(async () => ({ ok: null })),
        };
        const result = await persistKhetSceneMeta({
            k1: { khetId: 'k1', khetType: 'SceneObject', label: 'Sofa', folderId: 'folder-1' },
        }, {
            nodeType: 2,
            getActor: async () => actor,
        });
        expect(result.ok).toBe(true);
        expect(actor.setKhetSceneMeta).toHaveBeenCalledWith([
            { khetId: 'k1', customLabel: 'Sofa', folderId: 'folder-1' },
        ]);
    });
});
