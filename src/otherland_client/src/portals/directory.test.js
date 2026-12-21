import { describe, expect, it } from 'vitest';
import {
    canDeployMobilePortal,
    canRedialPortal,
    isMobileExpired,
    mergeDirectory,
    previewForNode,
} from './directory.js';

describe('portal directory', () => {
    it('lets users redial dialable portals and blocks guests', () => {
        expect(canRedialPortal({ destinationMode: 'dialable', canInteract: true })).toBe(true);
        expect(canRedialPortal({ destinationMode: 'fixed', canInteract: true })).toBe(false);
        expect(canRedialPortal({ destinationMode: 'dialable', canInteract: false })).toBe(false);
        expect(canDeployMobilePortal({ canInteract: false })).toBe(false);
    });

    it('merges directory nodes, bookmarks, and a direct id once each', () => {
        const list = mergeDirectory({
            nodes: [{ id: 'node-a', name: 'Atrium' }],
            bookmarks: [{ id: 'node-a', name: 'Atrium' }, { id: 'node-b', name: 'Dock' }],
            directId: 'aaaaa-aa',
        });
        expect(list.map((entry) => entry.id)).toEqual(['node-a', 'node-b', 'aaaaa-aa']);
    });

    it('builds a stable offline preview and expires mobile portals', () => {
        const preview = previewForNode('demo-node', []);
        expect(preview.name).toBe('demo-node');
        expect(preview.zenith).toMatch(/^#[0-9a-f]{6}$/);
        expect(isMobileExpired({ mobile: true, expiresAt: 1000 }, 1000)).toBe(true);
        expect(isMobileExpired({ mobile: false, expiresAt: 1000 }, 5000)).toBe(false);
    });
});
