/** Client-side guards that skip redundant ICP update/query calls. */

export const POSITION_EPSILON = 0.01;
export const POSITION_KEEPALIVE_MS = 30_000;
export const CANISTER_CACHE_TTL_MS = 10_000;
export const USERNAME_CACHE_TTL_MS = 60_000;
export const SIGNALING_REANNOUNCE_MS = 15_000;

/**
 * Tab is visible.
 * @param {*} doc
 * @returns {boolean}
 */
export function tabIsVisible(doc = typeof document !== 'undefined' ? document : null) {
    if (!doc) return true;
    return doc.visibilityState === 'visible';
}

/**
 * Return whether run background canister work.
 * @param {object} options Fields: signedIn, inNetworkNode, visible.
 * @returns {boolean}
 */
export function shouldRunBackgroundCanisterWork({
    signedIn = true,
    inNetworkNode = false,
    visible = true,
} = {}) {
    return Boolean(signedIn && inNetworkNode && visible);
}

/**
 * Positions close.
 * @param {*} a
 * @param {*} b
 * @param {number} epsilon
 * @returns {boolean}
 */
export function positionsClose(a, b, epsilon = POSITION_EPSILON) {
    if (!a || !b) return false;
    return Math.abs(Number(a.x) - Number(b.x)) <= epsilon
        && Math.abs(Number(a.y) - Number(b.y)) <= epsilon
        && Math.abs(Number(a.z) - Number(b.z)) <= epsilon;
}

/**
 * Skip identical coordinates while a player stands still.
 * When nobody else is in the node, skip keepalives too; resume as soon as
 * a later position query shows another player.
 */
export function shouldSendPositionUpdate({
    visible,
    inNetworkNode,
    othersPresent,
    lastSent,
    next,
    lastSentAt = 0,
    now = Date.now(),
    keepaliveMs = POSITION_KEEPALIVE_MS,
} = {}) {
    if (!visible || !inNetworkNode || !next) return false;
    if (!lastSent) return true;
    if (!positionsClose(lastSent, next)) return true;
    if (!othersPresent) return false;
    return (now - lastSentAt) >= keepaliveMs;
}

/**
 * Return whether announce peer.
 * @param {object} options Fields: connected, lastAnnouncedAt, now, intervalMs.
 * @returns {boolean}
 */
export function shouldAnnouncePeer({
    connected = false,
    lastAnnouncedAt = 0,
    now = Date.now(),
    intervalMs = SIGNALING_REANNOUNCE_MS,
} = {}) {
    if (connected) return false;
    if (!lastAnnouncedAt) return true;
    return (now - lastAnnouncedAt) >= intervalMs;
}

/**
 * Create ttl cache.
 * @param {Array} ttlMs
 * @returns {object}
 */
export function createTtlCache(ttlMs) {
    let value;
    let storedAt = 0;
    let inflight = null;
    return {
        get(now = Date.now()) {
            if (value !== undefined && now - storedAt < ttlMs) return value;
            return undefined;
        },
        set(next, now = Date.now()) {
            value = next;
            storedAt = now;
        },
        invalidate() {
            value = undefined;
            storedAt = 0;
            inflight = null;
        },
        async load(loader, now = Date.now()) {
            const cached = this.get(now);
            if (cached !== undefined) return cached;
            if (inflight) return inflight;
            inflight = Promise.resolve()
                .then(loader)
                .then((result) => {
                    this.set(result);
                    inflight = null;
                    return result;
                })
                .catch((error) => {
                    inflight = null;
                    throw error;
                });
            return inflight;
        },
    };
}
