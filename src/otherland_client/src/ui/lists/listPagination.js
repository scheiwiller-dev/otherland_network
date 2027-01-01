/** Shared 10-item pagination for TreeHouse and Network Nodes lists. */

export const LIST_PAGE_SIZE = 10;

/**
 * Paginate list.
 * @param {Array} items
 * @param {number} page
 * @param {object} options Fields: pageSize, focusIndex.
 * @returns {void}
 */
export function paginateList(items, page = 1, {
    pageSize = LIST_PAGE_SIZE,
    focusIndex = -1,
} = {}) {
    const list = Array.isArray(items) ? items : [];
    const size = Math.max(1, Number(pageSize) || LIST_PAGE_SIZE);
    const total = list.length;
    const pageCount = Math.max(1, Math.ceil(total / size) || 1);
    let current = Number.isFinite(Number(page)) ? Math.floor(Number(page)) : 1;
    if (focusIndex >= 0 && total > size) {
        current = Math.floor(focusIndex / size) + 1;
    }
    if (current < 1) current = 1;
    if (current > pageCount) current = pageCount;
    const start = (current - 1) * size;
    return {
        items: list.slice(start, start + size),
        page: current,
        pageCount,
        total,
        pageSize: size,
        paginated: total > size,
        hasPrevious: current > 1,
        hasNext: current < pageCount,
        label: `Page ${current} of ${pageCount}`,
        start,
    };
}
