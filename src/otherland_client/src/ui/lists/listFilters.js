/** Shared filter, search, and sort helpers for TreeHouse, Nodes, and Friends tables. */

export const STATUS_RANK = {
    online: 0,
    maintenance: 1,
    away: 1,
    offline: 2,
};

export const DEFAULT_LIST_FILTER = Object.freeze({
    status: 'all',
    ownedOnly: false,
    query: '',
    sort: 'status',
});

export const DEFAULT_FRIEND_FILTER = Object.freeze({
    status: 'all',
    ownedOnly: false,
    query: '',
    sort: 'status',
});

const listStates = {
    treehouse: { ...DEFAULT_LIST_FILTER },
    nodes: { ...DEFAULT_LIST_FILTER },
    friends: { ...DEFAULT_FRIEND_FILTER },
};

/**
 * Default filter for.
 * @param {string} kind
 * @returns {*}
 */
export function defaultFilterFor(kind) {
    return kind === 'friends' ? { ...DEFAULT_FRIEND_FILTER } : { ...DEFAULT_LIST_FILTER };
}

/**
 * Return list filter.
 * @param {string} kind
 * @returns {object}
 */
export function getListFilter(kind) {
    return { ...(listStates[kind] || defaultFilterFor(kind)) };
}

/**
 * Set list filter.
 * @param {string} kind
 * @param {*} next
 * @returns {void}
 */
export function setListFilter(kind, next = {}) {
    const base = defaultFilterFor(kind);
    listStates[kind] = {
        ...base,
        ...next,
        status: String(next.status || base.status),
        ownedOnly: Boolean(next.ownedOnly),
        query: String(next.query || '').trim(),
        sort: String(next.sort || base.sort),
    };
    return getListFilter(kind);
}

/**
 * Reset list filter.
 * @param {string} kind
 * @returns {*}
 */
export function resetListFilter(kind) {
    listStates[kind] = defaultFilterFor(kind);
    return getListFilter(kind);
}

/**
 * Return whether default list filter.
 * @param {string} kind
 * @param {*} filter
 * @returns {boolean}
 */
export function isDefaultListFilter(kind, filter = getListFilter(kind)) {
    const defaults = defaultFilterFor(kind);
    return filter.status === defaults.status
        && Boolean(filter.ownedOnly) === Boolean(defaults.ownedOnly)
        && String(filter.query || '') === ''
        && filter.sort === defaults.sort;
}

/**
 * Status rank.
 * @param {*} status
 * @returns {*}
 */
export function statusRank(status) {
    const key = String(status || 'offline');
    return Object.prototype.hasOwnProperty.call(STATUS_RANK, key) ? STATUS_RANK[key] : 3;
}

function textOf(value) {
    return String(value || '').toLowerCase();
}

/**
 * Matches query.
 * @param {Array} haystacks
 * @param {number} query
 * @returns {boolean}
 */
export function matchesQuery(haystacks, query) {
    const needle = textOf(query).trim();
    if (!needle) return true;
    return (haystacks || []).some((value) => textOf(value).includes(needle));
}

function compareText(a, b) {
    return textOf(a).localeCompare(textOf(b));
}

/**
 * Sort list entries.
 * @param {Array} entries
 * @param {*} sort
 * @param {object} options Fields: nameOf, statusOf, ownedOf.
 * @returns {void}
 */
export function sortListEntries(entries, sort, {
    nameOf = (entry) => entry.name || entry.label || entry.title || '',
    statusOf = (entry) => entry.statusKey || entry.status || 'offline',
    ownedOf = (entry) => Boolean(entry.owned),
} = {}) {
    const list = Array.isArray(entries) ? [...entries] : [];
    list.sort((left, right) => {
        if (sort === 'name-asc') return compareText(nameOf(left), nameOf(right));
        if (sort === 'name-desc') return compareText(nameOf(right), nameOf(left));
        if (sort === 'owned') {
            const ownedDelta = Number(ownedOf(right)) - Number(ownedOf(left));
            if (ownedDelta) return ownedDelta;
        }
        const statusDelta = statusRank(statusOf(left)) - statusRank(statusOf(right));
        if (statusDelta) return statusDelta;
        const ownedDelta = Number(ownedOf(right)) - Number(ownedOf(left));
        if (ownedDelta) return ownedDelta;
        return compareText(nameOf(left), nameOf(right));
    });
    return list;
}

/**
 * Apply list filter.
 * @param {Array} entries
 * @param {*} filter
 * @param {Array} accessors
 * @returns {void}
 */
export function applyListFilter(entries, filter, accessors = {}) {
    const {
        statusOf = (entry) => entry.statusKey || entry.status || 'offline',
        ownedOf = (entry) => Boolean(entry.owned),
        searchOf = (entry) => [entry.name, entry.label, entry.title, entry.host, entry.owner, entry.canisterId, entry.principal],
    } = accessors;
    const current = { ...defaultFilterFor('nodes'), ...(filter || {}) };
    const filtered = (Array.isArray(entries) ? entries : []).filter((entry) => {
        if (current.status !== 'all' && statusOf(entry) !== current.status) return false;
        if (current.ownedOnly && !ownedOf(entry)) return false;
        return matchesQuery(searchOf(entry), current.query);
    });
    return sortListEntries(filtered, current.sort, {
        nameOf: accessors.nameOf,
        statusOf,
        ownedOf,
    });
}
