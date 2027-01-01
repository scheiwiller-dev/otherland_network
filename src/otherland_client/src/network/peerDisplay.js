/** Profile Peer ID label text for generating, waiting, and offline states. */

export const PEER_ID_GENERATING = 'Generating Peer ID ...';
export const PEER_ID_WAITING = 'Waiting for Peer ID...';
export const PEER_ID_UNAVAILABLE = 'Peer ID unavailable (offline)';

/** Write the Profile Peer ID label. Missing DOM nodes are ignored. */
export function setPeerIdDisplay(text, doc = globalThis.document) {
    const el = doc && typeof doc.getElementById === 'function'
        ? doc.getElementById('peerid-display')
        : null;
    if (el) el.textContent = text;
}

/**
 * Return whether copyable peer id.
 * @param {*} value
 * @returns {boolean}
 */
export function isCopyablePeerId(value) {
    const text = String(value || '').trim();
    if (!text) return false;
    return text !== PEER_ID_GENERATING
        && text !== PEER_ID_WAITING
        && text !== PEER_ID_UNAVAILABLE
        && !/generating|waiting|unavailable/i.test(text);
}
