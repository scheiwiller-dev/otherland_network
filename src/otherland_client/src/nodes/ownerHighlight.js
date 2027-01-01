/** Owner-row highlighting shared by the TreeHouse and Network Nodes lists. */

export function isOwnedNode(node, { userPrincipal = '', ownedIds = [] } = {}) {
    if (!node) return false;
    const principal = String(userPrincipal || '');
    if (principal && node.owner === principal) return true;
    return Array.isArray(ownedIds) && Boolean(node.canisterId) && ownedIds.includes(node.canisterId);
}

/**
 * Return whether owned treehouse.
 * @param {number} entry
 * @returns {boolean}
 */
export function isOwnedTreehouse(entry) {
    return Boolean(entry && (entry.owned || entry.kind === 'own'));
}

/**
 * Owner row class.
 * @param {*} owned
 * @returns {*}
 */
export function ownerRowClass(owned) {
    return owned ? 'is-owner-row' : '';
}

/**
 * Owner badge html.
 * @param {*} owned
 * @returns {*}
 */
export function ownerBadgeHtml(owned) {
    return owned ? '<span class="owner-pill">Owner</span>' : '';
}
