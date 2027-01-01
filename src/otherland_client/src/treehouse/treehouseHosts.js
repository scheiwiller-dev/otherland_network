/** Resolve TreeHouse row host labels and Friend badges from stored metadata. */

export function treehouseHostLabel(entry, { friendUsernames = new Map() } = {}) {
    if (!entry || entry.kind === 'own') return 'You';
    const principal = String(entry.ownerPrincipal || '').trim();
    const storedName = String(entry.ownerUsername || '').trim();
    const friendName = principal && friendUsernames.get ? String(friendUsernames.get(principal) || '').trim() : '';
    if (friendName) return friendName;
    if (storedName) return storedName;
    if (principal) return principal;
    const host = String(entry.host || '').trim();
    if (host && host !== entry.peerId) return host;
    return host || String(entry.peerId || '');
}

/**
 * Treehouse is friend.
 * @param {number} entry
 * @param {Array} friendPrincipals
 * @returns {boolean}
 */
export function treehouseIsFriend(entry, friendPrincipals) {
    const principal = String(entry?.ownerPrincipal || '').trim();
    if (!principal || !friendPrincipals) return false;
    if (typeof friendPrincipals.has === 'function') return friendPrincipals.has(principal);
    return Array.isArray(friendPrincipals) && friendPrincipals.includes(principal);
}

/**
 * Apply treehouse friend meta.
 * @param {Array} entries
 * @param {object} options Fields: friendPrincipals, friendUsernames.
 * @returns {void}
 */
export function applyTreehouseFriendMeta(entries, {
    friendPrincipals = new Set(),
    friendUsernames = new Map(),
} = {}) {
    return (Array.isArray(entries) ? entries : []).map((entry) => {
        const friend = treehouseIsFriend(entry, friendPrincipals);
        return {
            ...entry,
            host: treehouseHostLabel(entry, { friendUsernames }),
            friend,
        };
    });
}
