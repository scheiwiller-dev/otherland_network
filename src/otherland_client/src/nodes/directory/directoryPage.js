/** Paginated directory queries: 20 rows per page, clamped to 50. */

export const DIRECTORY_PAGE_SIZE = 20;
export const DIRECTORY_PAGE_MAX = 50;

/**
 * Clamp a directory page size to 1..50, defaulting to 20.
 * @param {number} limit Requested page size.
 * @returns {number}
 */
export function clampDirectoryLimit(limit = DIRECTORY_PAGE_SIZE) {
    const value = Number(limit);
    if (!Number.isFinite(value) || value <= 0) return DIRECTORY_PAGE_SIZE;
    return Math.min(DIRECTORY_PAGE_MAX, Math.floor(value));
}

/**
 * Return whether the value looks like a DirectoryPage record.
 * @param {*} value Actor reply.
 * @returns {boolean}
 */
export function isDirectoryPage(value) {
    return Boolean(
        value
        && typeof value === 'object'
        && Array.isArray(value.items)
        && ('hasMore' in value || 'total' in value),
    );
}

/**
 * Normalize directory page.
 * @param {object} raw
 * @param {object} options Fields: offset, limit.
 * @returns {void}
 */
export function normalizeDirectoryPage(raw, { offset = 0, limit = DIRECTORY_PAGE_SIZE } = {}) {
    if (isDirectoryPage(raw)) {
        const items = raw.items || [];
        const pageLimit = clampDirectoryLimit(raw.limit ?? limit);
        const pageOffset = Number(raw.offset ?? offset) || 0;
        const total = Number(raw.total ?? items.length) || 0;
        return {
            items,
            total,
            offset: pageOffset,
            limit: pageLimit,
            hasMore: Boolean(raw.hasMore ?? (pageOffset + items.length < total)),
        };
    }
    const rows = Array.isArray(raw) ? raw : [];
    const pageLimit = clampDirectoryLimit(limit);
    const pageOffset = Math.max(0, Number(offset) || 0);
    const items = rows.slice(pageOffset, pageOffset + pageLimit);
    return {
        items,
        total: rows.length,
        offset: pageOffset,
        limit: pageLimit,
        hasMore: pageOffset + items.length < rows.length,
    };
}

/**
 * Fetch all directory pages.
 * @param {number} fetchPage
 * @param {object} options Fields: pageSize, maxPages.
 * @returns {Promise<void>}
 */
export async function fetchAllDirectoryPages(fetchPage, {
    pageSize = DIRECTORY_PAGE_SIZE,
    maxPages = 500,
} = {}) {
    const items = [];
    let offset = 0;
    for (let pageIndex = 0; pageIndex < maxPages; pageIndex += 1) {
        const raw = await fetchPage(offset, pageSize);
        if (!isDirectoryPage(raw) && Array.isArray(raw) && pageIndex === 0) {
            return raw;
        }
        const page = normalizeDirectoryPage(raw, { offset, limit: pageSize });
        items.push(...page.items);
        if (!page.hasMore || page.items.length === 0) break;
        offset = page.offset + page.items.length;
    }
    return items;
}

/**
 * Directory filter active.
 * @param {*} filter
 * @returns {void}
 */
export function directoryFilterActive(filter = {}) {
    const query = String(filter.query || '').trim();
    return Boolean(query)
        || (filter.status && filter.status !== 'all')
        || Boolean(filter.ownedOnly)
        || (filter.sort && filter.sort !== 'status');
}
