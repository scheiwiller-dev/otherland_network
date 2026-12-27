import { describe, expect, it } from 'vitest';
import { LIST_PAGE_SIZE, paginateList } from './listPagination.js';

describe('list pagination', () => {
    it('does not paginate 10 or fewer entries', () => {
        const items = Array.from({ length: 10 }, (_, i) => i + 1);
        const page = paginateList(items, 1);
        expect(LIST_PAGE_SIZE).toBe(10);
        expect(page.paginated).toBe(false);
        expect(page.items).toEqual(items);
        expect(page.label).toBe('Page 1 of 1');
        expect(page.hasNext).toBe(false);
    });

    it('pages at 10 items and reports Page X of Y', () => {
        const items = Array.from({ length: 21 }, (_, i) => i + 1);
        const first = paginateList(items, 1);
        expect(first.paginated).toBe(true);
        expect(first.items).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        expect(first.label).toBe('Page 1 of 3');
        expect(first.hasPrevious).toBe(false);
        expect(first.hasNext).toBe(true);

        const last = paginateList(items, 3);
        expect(last.items).toEqual([21]);
        expect(last.label).toBe('Page 3 of 3');
        expect(last.hasNext).toBe(false);
    });

    it('clamps an out-of-range page when the list shrinks', () => {
        const items = Array.from({ length: 11 }, (_, i) => i + 1);
        expect(paginateList(items, 9).page).toBe(2);
        expect(paginateList(items.slice(0, 4), 2).page).toBe(1);
        expect(paginateList([], 5).label).toBe('Page 1 of 1');
        expect(paginateList(null, 0).items).toEqual([]);
    });

    it('jumps to the page that contains the connected row', () => {
        const items = Array.from({ length: 25 }, (_, i) => i);
        const focused = paginateList(items, 1, { focusIndex: 14 });
        expect(focused.page).toBe(2);
        expect(focused.items[0]).toBe(10);
        expect(focused.items).toContain(14);
    });
});
