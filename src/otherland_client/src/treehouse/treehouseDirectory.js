/** Build the unified TreeHouse list: own house, invite, then visited remotes. */

export function shortPeerLabel(peerId) {
    const id = String(peerId || '').trim();
    if (!id) return 'Friend TreeHouse';
    return id.length > 12 ? `TreeHouse ${id.slice(0, 8)}…` : `TreeHouse ${id}`;
}

/**
 * Build treehouse entries.
 * @param {object} options Fields: ownLabel, invitePeerId, inviteLabel, visited, friends.
 * @returns {void}
 */
export function buildTreehouseEntries({
    ownLabel = 'My TreeHouse',
    invitePeerId = '',
    inviteLabel = '',
    visited = [],
    friends = [],
} = {}) {
    const entries = [{
        id: 'own',
        kind: 'own',
        peerId: null,
        label: ownLabel,
        host: 'You',
        ownerPrincipal: '',
        ownerUsername: '',
        owned: true,
        invite: false,
        canForget: false,
        friend: false,
    }];

    const inviteId = String(invitePeerId || '').trim();
    if (inviteId) {
        entries.push({
            id: `invite:${inviteId}`,
            kind: 'invite',
            peerId: inviteId,
            label: String(inviteLabel || '').trim() || shortPeerLabel(inviteId),
            host: inviteId,
            ownerPrincipal: '',
            ownerUsername: '',
            owned: false,
            invite: true,
            canForget: false,
            friend: false,
        });
    }

    const listedPeerIds = new Set(inviteId ? [inviteId] : []);
    for (const item of Array.isArray(friends) ? friends : []) {
        const peerId = String(item?.peerId || '').trim();
        if (!peerId || listedPeerIds.has(peerId) || item?.open === false) continue;
        listedPeerIds.add(peerId);
        const ownerUsername = String(item.ownerUsername || item.label || '').trim();
        const ownerPrincipal = String(item.ownerPrincipal || item.friend || '').trim();
        entries.push({
            id: `friend:${peerId}`,
            kind: 'friend',
            peerId,
            label: String(item.label || '').trim() || (ownerUsername ? `${ownerUsername}'s TreeHouse` : shortPeerLabel(peerId)),
            host: ownerUsername || ownerPrincipal || peerId,
            ownerPrincipal,
            ownerUsername,
            owned: false,
            invite: false,
            canForget: false,
            friend: true,
        });
    }

    for (const item of Array.isArray(visited) ? visited : []) {
        const peerId = String(item?.peerId || '').trim();
        if (!peerId || listedPeerIds.has(peerId)) continue;
        listedPeerIds.add(peerId);
        const ownerUsername = String(item.ownerUsername || '').trim();
        const ownerPrincipal = String(item.ownerPrincipal || '').trim();
        entries.push({
            id: `visited:${peerId}`,
            kind: 'visited',
            peerId,
            label: String(item.label || '').trim() || shortPeerLabel(peerId),
            host: ownerUsername || ownerPrincipal || peerId,
            ownerPrincipal,
            ownerUsername,
            owned: false,
            invite: false,
            canForget: true,
            lastVisitedAt: item.lastVisitedAt || 0,
            friend: false,
        });
    }

    return entries;
}

/**
 * Treehouse entry connected.
 * @param {number} entry
 * @param {number} connection
 * @returns {boolean}
 */
export function treehouseEntryConnected(entry, connection) {
    if (!entry || !connection?.worldConnected) return false;
    if (entry.kind === 'own') return connection.nodeType === 0;
    return connection.nodeType === 1 && String(connection.peerId || '') === String(entry.peerId || '');
}
