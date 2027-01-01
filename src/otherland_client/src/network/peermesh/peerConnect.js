/** Dial a PeerJS data channel, or return null when the broker cannot connect. */

export function connectPeer(peer, peerId) {
    if (!peer || peer.destroyed || typeof peer.connect !== 'function' || !peerId) {
        return null;
    }
    try {
        return peer.connect(peerId) || null;
    } catch {
        return null;
    }
}
