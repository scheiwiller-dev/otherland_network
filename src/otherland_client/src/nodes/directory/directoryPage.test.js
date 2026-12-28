import { describe, expect, it, vi } from 'vitest';
import {
    DIRECTORY_PAGE_SIZE,
    clampDirectoryLimit,
    directoryFilterActive,
    fetchAllDirectoryPages,
    normalizeDirectoryPage,
} from './directoryPage.js';

describe('directory pagination', () => {
    it('defaults to 20 rows and clamps to 50', () => {
        expect(DIRECTORY_PAGE_SIZE).toBe(20);
        expect(clampDirectoryLimit(0)).toBe(20);
        expect(clampDirectoryLimit(80)).toBe(50);
        expect(clampDirectoryLimit(12)).toBe(12);
    });

    it('normalizes a canister page and a legacy array', () => {
        const page = normalizeDirectoryPage({
            items: [{ canisterId: 'a' }],
            total: 21,
            offset: 0,
            limit: 20,
            hasMore: true,
        });
        expect(page.hasMore).toBe(true);
        expect(page.total).toBe(21);

        const legacy = normalizeDirectoryPage(
            Array.from({ length: 25 }, (_, i) => ({ canisterId: String(i) })),
            { offset: 20, limit: 20 },
        );
        expect(legacy.items).toHaveLength(5);
        expect(legacy.hasMore).toBe(false);
    });

    it('walks every page until hasMore is false', async () => {
        const fetchPage = vi.fn(async (offset) => {
            if (offset === 0) {
                return { items: Array.from({ length: 20 }, (_, i) => i), total: 25, offset: 0, limit: 20, hasMore: true };
            }
            return { items: [20, 21, 22, 23, 24], total: 25, offset: 20, limit: 20, hasMore: false };
        });
        await expect(fetchAllDirectoryPages(fetchPage)).resolves.toHaveLength(25);
        expect(fetchPage).toHaveBeenCalledTimes(2);
        expect(fetchPage).toHaveBeenNthCalledWith(1, 0, 20);
        expect(fetchPage).toHaveBeenNthCalledWith(2, 20, 20);
    });

    it('treats search and owned-only filters as active', () => {
        expect(directoryFilterActive({ query: '', status: 'all', ownedOnly: false, sort: 'status' })).toBe(false);
        expect(directoryFilterActive({ query: 'plaza', status: 'all', ownedOnly: false, sort: 'status' })).toBe(true);
        expect(directoryFilterActive({ query: '', status: 'all', ownedOnly: true, sort: 'status' })).toBe(true);
    });
});
