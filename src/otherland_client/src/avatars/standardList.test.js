import { describe, expect, it } from 'vitest';
import {
    addStandardAvatar,
    normalizeStandardAvatarList,
    removeStandardAvatar,
    renameStandardAvatar,
    resolveWorldStandardAvatars,
    standardAvatarsFromCanister,
    standardAvatarToCanister,
} from './standardList.js';

describe('world editor standard avatar list', () => {
    it('adds, renames, and removes curated Library avatars', () => {
        let list = [];
        const added = addStandardAvatar(list, {
            id: 'std-1',
            name: '  Traveler  ',
            libraryId: 'lib_hero',
            hash: 'abc',
            khetId: 'khet-hero',
        });
        expect(added.ok).toBe(true);
        expect(added.list).toEqual([{
            id: 'std-1',
            name: 'Traveler',
            libraryId: 'lib_hero',
            hash: 'abc',
            khetId: 'khet-hero',
        }]);

        const duplicate = addStandardAvatar(added.list, { id: 'std-2', libraryId: 'lib_hero', name: 'Copy' });
        expect(duplicate.ok).toBe(false);

        const renamed = renameStandardAvatar(added.list, 'std-1', 'Neon Traveler');
        expect(renamed.list[0].name).toBe('Neon Traveler');

        const removed = removeStandardAvatar(renamed.list, 'std-1');
        expect(removed.list).toEqual([]);
    });

    it('falls back to Avatar khets when a world has no curated list yet', () => {
        const resolved = resolveWorldStandardAvatars([], {
            chair: { khetId: 'chair', khetType: 'SceneObject' },
            hero: { khetId: 'hero', khetType: 'Avatar', name: 'Hero', hash: 'h1' },
        });
        expect(resolved).toEqual([{
            id: 'hero',
            name: 'Hero',
            libraryId: '',
            hash: 'h1',
            khetId: 'hero',
        }]);
    });

    it('round-trips canister records and drops invalid rows', () => {
        const canister = standardAvatarToCanister({
            id: 'std-1',
            name: 'Guide',
            libraryId: 'lib_1',
            hash: 'zz',
            khetId: 'khet-1',
        });
        expect(canister.avatarId).toBe('std-1');
        expect(standardAvatarsFromCanister([canister, null, { name: 'Nope' }])).toEqual([
            normalizeStandardAvatarList([{
                id: 'std-1',
                name: 'Guide',
                libraryId: 'lib_1',
                hash: 'zz',
                khetId: 'khet-1',
            }])[0],
        ]);
    });
});
