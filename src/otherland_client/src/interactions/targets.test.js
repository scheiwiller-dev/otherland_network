import { describe, expect, it } from 'vitest';
import { resolveEmitTargets } from './targets.js';

describe('emit target resolution', () => {
    const khets = {
        'lamp-1': { khetId: 'lamp-1', folderId: 'folder-lamps', tags: ['glow'] },
        'lamp-2': { khetId: 'lamp-2', folderId: 'folder-lamps', tags: [] },
        chair: { khetId: 'chair', folderId: '', tags: ['seat'] },
    };
    const folders = [{ folderId: 'folder-lamps', name: 'Lamps' }];
    const lights = [
        { lightId: 'light-a', group: 'porch' },
        { lightId: 'lamp-1', group: '' },
    ];

    it('resolves a single target khet id', () => {
        expect(resolveEmitTargets({ targetKhetId: 'lamp-1', khets, folders, lights })).toEqual({
            khetIds: ['lamp-1'],
            lightIds: ['lamp-1'],
        });
    });

    it('resolves folders, tags, and light groups', () => {
        expect(resolveEmitTargets({ targetGroup: 'Lamps', khets, folders, lights }).khetIds.sort())
            .toEqual(['lamp-1', 'lamp-2']);
        expect(resolveEmitTargets({ targetGroup: 'glow', khets, folders, lights }).khetIds).toEqual(['lamp-1']);
        expect(resolveEmitTargets({ targetGroup: 'porch', khets, folders, lights }).lightIds).toEqual(['light-a']);
    });
});
