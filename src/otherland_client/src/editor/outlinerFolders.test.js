import { describe, expect, it } from 'vitest';
import {
    assignItemFolder,
    childFolders,
    createFolder,
    deleteFolderSafely,
    nestFolder,
    normalizeFolderList,
    renameFolder,
    setFolderCollapsed,
    uniqueFolderName,
    unfiledKhets,
} from './outlinerFolders.js';

describe('outliner folders', () => {
    it('creates nested folders and rejects cycles', () => {
        const root = createFolder([], { name: 'Rooms', folderId: 'folder-rooms' });
        expect(root.ok).toBe(true);
        const child = createFolder(root.folders, {
            name: 'Furniture',
            parentId: 'folder-rooms',
            folderId: 'folder-furniture',
        });
        expect(child.ok).toBe(true);
        expect(childFolders(child.folders, 'folder-rooms').map((folder) => folder.folderId))
            .toEqual(['folder-furniture']);
        const cycle = nestFolder(child.folders, 'folder-rooms', 'folder-furniture');
        expect(cycle.ok).toBe(false);
        expect(cycle.folders.find((folder) => folder.folderId === 'folder-rooms').parentId).toBe('');
    });

    it('renames, collapses, and uniquifies folder names', () => {
        const created = createFolder([], { name: 'Props', folderId: 'folder-props' });
        const renamed = renameFolder(created.folders, 'folder-props', '  Stage Props  ');
        expect(renamed.folders[0].name).toBe('Stage Props');
        const collapsed = setFolderCollapsed(renamed.folders, 'folder-props', true);
        expect(collapsed.folders[0].collapsed).toBe(true);
        expect(uniqueFolderName(collapsed.folders, 'Stage Props')).toBe('Stage Props 2');
    });

    it('moves items into folders and leaves unknown assignments unfiled', () => {
        const created = createFolder([], { name: 'Walls', folderId: 'folder-walls' });
        const wall = assignItemFolder({ khetId: 'wall-1' }, 'folder-walls', created.folders);
        const orphan = assignItemFolder({ khetId: 'chair-1', folderId: 'missing' }, 'missing', created.folders);
        expect(wall.folderId).toBe('folder-walls');
        expect(orphan.folderId).toBe('');
        expect(unfiledKhets([wall, orphan], created.folders).map((khet) => khet.khetId)).toEqual(['chair-1']);
    });

    it('deletes a folder without deleting scene objects', () => {
        let folders = createFolder([], { name: 'Room', folderId: 'folder-room' }).folders;
        folders = createFolder(folders, {
            name: 'Art',
            parentId: 'folder-room',
            folderId: 'folder-art',
        }).folders;
        const khets = {
            sofa: { khetId: 'sofa', folderId: 'folder-room', label: 'Sofa' },
            frame: { khetId: 'frame', folderId: 'folder-art', label: 'Picture' },
            lamp: { khetId: 'lamp', folderId: '', label: 'Lamp' },
        };
        const deleted = deleteFolderSafely(folders, 'folder-room', khets);
        expect(deleted.ok).toBe(true);
        expect(deleted.folders.map((folder) => folder.folderId)).toEqual(['folder-art']);
        expect(deleted.folders[0].parentId).toBe('');
        expect(deleted.khets.find((khet) => khet.khetId === 'sofa').folderId).toBe('');
        expect(deleted.khets.find((khet) => khet.khetId === 'frame').folderId).toBe('folder-art');
        expect(deleted.khets.find((khet) => khet.khetId === 'lamp').folderId).toBe('');
        expect(deleted.movedKhetIds).toEqual(['sofa']);
        expect(deleted.khets).toHaveLength(3);
    });

    it('loads missing folder lists as empty for existing worlds', () => {
        expect(normalizeFolderList(undefined)).toEqual([]);
        expect(normalizeFolderList(null)).toEqual([]);
        expect(normalizeFolderList([{ name: 'No id' }])).toEqual([]);
    });
});
