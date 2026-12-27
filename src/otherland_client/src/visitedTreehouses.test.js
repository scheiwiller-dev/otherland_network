import { describe, expect, it } from 'vitest';
import {
    VISITED_TREEHOUSES_KEY,
    forgetVisitedTreehouse,
    loadVisitedTreehouses,
    rememberVisitedTreehouse,
} from './visitedTreehouses.js';

function memoryStorage(initial = {}) {
    const data = { ...initial };
    return {
        getItem(key) {
            return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
        },
        setItem(key, value) {
            data[key] = String(value);
        },
        data,
    };
}

describe('visited TreeHouse history', () => {
    it('persists peerId, label, and last visited timestamp', () => {
        const storage = memoryStorage();
        rememberVisitedTreehouse({
            peerId: 'peer-aaa',
            label: 'Ada TreeHouse',
            lastVisitedAt: 1000,
        }, storage);
        rememberVisitedTreehouse({
            peerId: 'peer-bbb',
            label: 'Bea TreeHouse',
            lastVisitedAt: 2000,
        }, storage);

        const loaded = loadVisitedTreehouses(storage);
        expect(loaded).toEqual([
            { peerId: 'peer-bbb', label: 'Bea TreeHouse', lastVisitedAt: 2000, ownerPrincipal: '', ownerUsername: '' },
            { peerId: 'peer-aaa', label: 'Ada TreeHouse', lastVisitedAt: 1000, ownerPrincipal: '', ownerUsername: '' },
        ]);
        expect(JSON.parse(storage.data[VISITED_TREEHOUSES_KEY])).toHaveLength(2);
    });

    it('updates an existing visit and can forget a stored TreeHouse', () => {
        const storage = memoryStorage();
        rememberVisitedTreehouse({ peerId: 'peer-aaa', label: 'Old', lastVisitedAt: 1 }, storage);
        rememberVisitedTreehouse({ peerId: 'peer-aaa', label: 'New label', lastVisitedAt: 9 }, storage);
        expect(loadVisitedTreehouses(storage)).toEqual([
            { peerId: 'peer-aaa', label: 'New label', lastVisitedAt: 9, ownerPrincipal: '', ownerUsername: '' },
        ]);

        forgetVisitedTreehouse('peer-aaa', storage);
        expect(loadVisitedTreehouses(storage)).toEqual([]);
    });

    it('ignores corrupt storage and blank peer ids', () => {
        const storage = memoryStorage({ [VISITED_TREEHOUSES_KEY]: '{nope' });
        expect(loadVisitedTreehouses(storage)).toEqual([]);
        expect(rememberVisitedTreehouse({ peerId: '  ' }, storage)).toEqual([]);
    });
});
