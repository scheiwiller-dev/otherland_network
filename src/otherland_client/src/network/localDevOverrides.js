/** Localhost-only query overrides for PeerJS signaling and short eject grace. */

export function isLocalDevHost(hostname = typeof location !== 'undefined' ? location.hostname : '') {
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.localhost');
}

function searchParams(search = typeof location !== 'undefined' ? location.search : '') {
    try {
        return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    } catch {
        return new URLSearchParams();
    }
}

/**
 * Local peer options.
 * @param {object} options Fields: hostname, search.
 * @returns {void}
 */
export function localPeerOptions({
    hostname,
    search,
} = {}) {
    const defaults = {
        host: '0.peerjs.com',
        port: 443,
        secure: true,
        path: '/',
    };
    if (!isLocalDevHost(hostname ?? (typeof location !== 'undefined' ? location.hostname : ''))) {
        return defaults;
    }
    const params = searchParams(search ?? (typeof location !== 'undefined' ? location.search : ''));
    const host = String(params.get('peerHost') || '').trim();
    if (!host) return defaults;
    const port = Number(params.get('peerPort') || 9000);
    const path = String(params.get('peerPath') || '/').trim() || '/';
    const secure = params.get('peerSecure') === '1' || params.get('peerSecure') === 'true';
    return {
        host,
        port: Number.isFinite(port) && port > 0 ? port : 9000,
        secure,
        path: path.startsWith('/') ? path : `/${path}`,
    };
}

/**
 * Local e2e grace seconds.
 * @param {object} options Fields: hostname, search.
 * @returns {void}
 */
export function localE2eGraceSeconds({
    hostname,
    search,
} = {}) {
    if (!isLocalDevHost(hostname ?? (typeof location !== 'undefined' ? location.hostname : ''))) {
        return 0;
    }
    const params = searchParams(search ?? (typeof location !== 'undefined' ? location.search : ''));
    const seconds = Number(params.get('e2eGraceSeconds'));
    if (!Number.isFinite(seconds) || seconds <= 0) return 0;
    return Math.min(60, Math.max(1, Math.round(seconds)));
}
