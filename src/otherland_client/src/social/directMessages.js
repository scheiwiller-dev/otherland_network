/** Direct-message channel ids and payload checks shared by chat and PeerJS. */

export function dmChannelId(peerOrPrincipal) {
    return String(peerOrPrincipal || '').trim();
}

export function isDirectMessage(message) {
    return Boolean(message && (message.channel === 'dm' || message.type === 'dm' || message.to));
}

export function dmBelongsToThread(message, { ownId, targetId }) {
    if (!isDirectMessage(message) || !targetId) return false;
    const sender = String(message.sender || '');
    const to = String(message.to || '');
    const target = String(targetId);
    const self = String(ownId || '');
    return (sender === target && (!to || to === self))
        || (sender === self && to === target);
}

export function formatDmTargetLabel(label, targetId) {
    const name = String(label || '').trim() || String(targetId || 'player');
    return `DM · ${name}`;
}

export function resolveDmPeerId(target, { peerPrincipals = new Map(), connectedPeers = new Map() } = {}) {
    const key = dmChannelId(target);
    if (!key) return null;
    if (connectedPeers.has(key)) return key;
    for (const [peerId, principal] of peerPrincipals.entries()) {
        if (principal === key || peerId === key) return peerId;
    }
    return connectedPeers.has(key) ? key : null;
}
