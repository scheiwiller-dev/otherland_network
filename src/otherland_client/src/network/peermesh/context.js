/**
 * Shared PeerJS mesh bookkeeping that is not part of the public `online` object.
 * Chat and mute handlers live here so peermesh.js can stay a thin facade.
 */

export const meshContext = {
    chatHandler: () => {},
    dmHandler: () => {},
    peerPresenceHandler: () => {},
    announcedPeers: new Set(),
    mutedPeerIds: new Set(),
    mutedPrincipals: new Set(),
    boundConnections: new WeakSet(),
    greetedConnections: new WeakSet(),
};

export function setChatHandler(handler) {
    meshContext.chatHandler = typeof handler === 'function' ? handler : () => {};
}

export function setPeerPresenceHandler(handler) {
    meshContext.peerPresenceHandler = typeof handler === 'function' ? handler : () => {};
}

export function setDmHandler(handler) {
    meshContext.dmHandler = typeof handler === 'function' ? handler : () => {};
}

export function setMutedPeers({ peerIds = [], principals = [] } = {}) {
    meshContext.mutedPeerIds.clear();
    meshContext.mutedPrincipals.clear();
    peerIds.forEach((id) => meshContext.mutedPeerIds.add(id));
    principals.forEach((id) => meshContext.mutedPrincipals.add(id));
}

export function isPeerMuted(peerId, peerPrincipals) {
    if (meshContext.mutedPeerIds.has(peerId)) return true;
    const principal = peerPrincipals?.get?.(peerId);
    return Boolean(principal && meshContext.mutedPrincipals.has(principal));
}
