import { describe, expect, it } from 'vitest';
import {
    applyListFilter,
    isDefaultListFilter,
    resetListFilter,
    setListFilter,
    sortListEntries,
} from './listFilters.js';

const entries = [
    { name: 'Zed', statusKey: 'offline', owned: false },
    { name: 'Ada', statusKey: 'online', owned: true },
    { name: 'Bea', statusKey: 'maintenance', owned: false },
    { name: 'Cy', statusKey: 'online', owned: false },
];

describe('list filters', () => {
    it('sorts online, then maintenance, then offline with stable name ties', () => {
        expect(sortListEntries(entries, 'status').map((entry) => entry.name)).toEqual(['Ada', 'Cy', 'Bea', 'Zed']);
    });

    it('filters by status, owner, and search text', () => {
        const filtered = applyListFilter(entries, {
            status: 'online',
            ownedOnly: true,
            query: 'ad',
            sort: 'status',
        }, {
            nameOf: (entry) => entry.name,
            statusOf: (entry) => entry.statusKey,
            ownedOf: (entry) => entry.owned,
            searchOf: (entry) => [entry.name],
        });
        expect(filtered.map((entry) => entry.name)).toEqual(['Ada']);
    });

    it('marks a non-default filter as active and can reset it', () => {
        resetListFilter('nodes');
        expect(isDefaultListFilter('nodes')).toBe(true);
        setListFilter('nodes', { status: 'offline', query: 'dock', sort: 'name-asc' });
        expect(isDefaultListFilter('nodes')).toBe(false);
        resetListFilter('nodes');
        expect(isDefaultListFilter('nodes')).toBe(true);
    });
});
