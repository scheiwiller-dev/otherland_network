/** Owned nodes for the signed-in user, including future multi-node registries. */
export function listOwnedNodes(nodes, userPrincipal) {
    const owner = String(userPrincipal || '');
    if (!owner || !Array.isArray(nodes)) return [];
    return nodes.filter((node) => node && node.owner === owner && node.canisterId);
}

/**
 * Find friend node.
 * @param {Array} nodes
 * @param {string} friendPrincipal
 * @returns {*|null}
 */
export function findFriendNode(nodes, friendPrincipal) {
    const friend = String(friendPrincipal || '');
    if (!friend || !Array.isArray(nodes)) return null;
    return nodes.find((node) => node && node.owner === friend && node.canisterId) || null;
}

/**
 * Visit node state.
 * @param {Array} nodes
 * @param {string} friendPrincipal
 * @returns {object}
 */
export function visitNodeState(nodes, friendPrincipal) {
    const node = findFriendNode(nodes, friendPrincipal);
    if (node) {
        return { available: true, node, reason: '' };
    }
    return {
        available: false,
        node: null,
        reason: 'This friend has no node you can visit. They may not have created a node yet, or the node is private and you have not been granted access.',
    };
}

/**
 * Invite node plan.
 * @param {Array} ownedNodes
 * @returns {object}
 */
export function inviteNodePlan(ownedNodes) {
    const owned = Array.isArray(ownedNodes) ? ownedNodes.filter((node) => node && node.canisterId) : [];
    if (owned.length === 0) {
        return {
            kind: 'none',
            nodes: [],
            reason: 'Create a node first, then you can invite friends to visit it.',
        };
    }
    if (owned.length === 1) {
        return { kind: 'single', nodes: owned, reason: '' };
    }
    return { kind: 'pick', nodes: owned, reason: '' };
}

/**
 * Node share link.
 * @param {number} origin
 * @param {boolean} canisterId
 * @returns {*}
 */
export function nodeShareLink(origin, canisterId) {
    const base = String(origin || '').replace(/\/$/, '');
    const id = String(canisterId || '').trim();
    if (!base || !id) return id;
    return `${base}/?node=${encodeURIComponent(id)}`;
}

/**
 * Principal key.
 * @param {*} value
 * @returns {string}
 */
export function principalKey(value) {
    if (!value) return '';
    if (typeof value === 'string') return value;
    if (typeof value.toText === 'function') return value.toText();
    return String(value);
}

/**
 * Allowed principal set.
 * @param {Array} allowedUsers
 * @returns {*}
 */
export function allowedPrincipalSet(allowedUsers) {
    return new Set((allowedUsers || []).map(principalKey).filter(Boolean));
}

/** Friends who are not already on the allow-list, skipping the node owner. */
export function friendsMissingAccess(friends, allowedUsers, ownerPrincipal) {
    const allowed = allowedPrincipalSet(allowedUsers);
    const owner = principalKey(ownerPrincipal);
    const missing = [];
    const seen = new Set();
    for (const friend of friends || []) {
        const key = principalKey(friend);
        if (!key || key === owner || allowed.has(key) || seen.has(key)) continue;
        seen.add(key);
        missing.push(friend);
    }
    return missing;
}

/**
 * Friend has access.
 * @param {*} friend
 * @param {Array} allowedUsers
 * @returns {*}
 */
export function friendHasAccess(friend, allowedUsers) {
    return allowedPrincipalSet(allowedUsers).has(principalKey(friend));
}

/**
 * Node picker label.
 * @param {*} node
 * @returns {*}
 */
export function nodePickerLabel(node) {
    const title = node && typeof node.title === 'string' ? node.title.trim() : '';
    if (title) return title;
    return node && node.canisterId ? node.canisterId : 'Node';
}
