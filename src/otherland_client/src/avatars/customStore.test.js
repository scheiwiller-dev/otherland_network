import { describe, expect, it } from 'vitest';
import {
    addCustomAvatar,
    emptyCustomAvatarState,
    getDefaultCustomAvatar,
    loadCustomAvatars,
    removeCustomAvatar,
    saveCustomAvatars,
    setDefaultCustomAvatar,
} from './customStore.js';

function memoryStorage(initial = {}) {
    const map = new Map(Object.entries(initial));
    return {
        getItem: (key) => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => { map.set(key, String(value)); },
    };
}

describe('profile custom avatar management', () => {
    it('adds Library avatars, picks a default, and persists for guests', () => {
        const storage = memoryStorage();
        let state = emptyCustomAvatarState();
        const first = addCustomAvatar(state, { libraryId: 'lib_a', name: 'Scout' });
        expect(first.ok).toBe(true);
        expect(first.state.defaultId).toBe('lib_a');

        const second = addCustomAvatar(first.state, { id: 'mine', libraryId: 'lib_b', name: 'Cloak' });
        const chosen = setDefaultCustomAvatar(second.state, 'mine');
        expect(chosen.ok).toBe(true);
        expect(getDefaultCustomAvatar(chosen.state).name).toBe('Cloak');

        saveCustomAvatars(chosen.state, storage);
        expect(loadCustomAvatars(storage).defaultId).toBe('mine');
        expect(loadCustomAvatars(storage).avatars).toHaveLength(2);
    });

    it('rejects duplicates and reassigns the default after removal', () => {
        const added = addCustomAvatar(emptyCustomAvatarState(), { libraryId: 'lib_a', name: 'Scout' });
        const duplicate = addCustomAvatar(added.state, { libraryId: 'lib_a', name: 'Again' });
        expect(duplicate.ok).toBe(false);

        const removed = removeCustomAvatar(added.state, 'lib_a');
        expect(removed.state.avatars).toEqual([]);
        expect(removed.state.defaultId).toBeNull();
        expect(setDefaultCustomAvatar(removed.state, 'missing').ok).toBe(false);
    });
});
