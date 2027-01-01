/** Friend online/away heartbeats and presence lookups against Administrator. */

import { user } from '../runtime/userState.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('friendsPresence');

export const HEARTBEAT_INTERVAL_MS = 75_000;
export const ONLINE_WINDOW_MS = 3 * 60_000;
export const AWAY_WINDOW_MS = 15 * 60_000;

let heartbeatTimer = null;
let visibilityBound = false;
let lastPresence = [];

/**
 * Presence status from last seen.
 * @param {Array} lastSeenMs
 * @param {Array} nowMs
 * @returns {string}
 */
export function presenceStatusFromLastSeen(lastSeenMs, nowMs = Date.now()) {
    const seen = Number(lastSeenMs) || 0;
    if (seen <= 0) return 'offline';
    const age = Math.max(0, nowMs - seen);
    if (age <= ONLINE_WINDOW_MS) return 'online';
    if (age <= AWAY_WINDOW_MS) return 'away';
    return 'offline';
}

/**
 * Candid status key.
 * @param {*} status
 * @returns {string}
 */
export function candidStatusKey(status) {
    if (!status) return 'offline';
    if (typeof status === 'string') return status;
    if (typeof status === 'object') {
        if ('online' in status) return 'online';
        if ('away' in status) return 'away';
        if ('offline' in status) return 'offline';
    }
    return 'offline';
}

/**
 * Last seen to ms.
 * @param {*} value
 * @returns {number}
 */
export function lastSeenToMs(value) {
    if (typeof value === 'bigint') {
        return value > 100_000_000_000_000n ? Number(value / 1_000_000n) : Number(value);
    }
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric <= 0) return 0;
    return numeric > 1e14 ? Math.floor(numeric / 1e6) : numeric;
}

/**
 * Presence badge label.
 * @param {*} status
 * @returns {string}
 */
export function presenceBadgeLabel(status) {
    const key = candidStatusKey(status);
    if (key === 'online') return 'Online';
    if (key === 'away') return 'Away';
    return 'Offline';
}

function isAuthenticated() {
    return Boolean(user.getUserPrincipal());
}

function tabIsVisible() {
    if (typeof document === 'undefined') return true;
    return document.visibilityState === 'visible';
}

/**
 * Send heartbeat.
 * @returns {Promise<boolean>}
 * Side effect: Calls a canister actor.
 */
export async function sendHeartbeat() {
    if (!isAuthenticated() || !tabIsVisible()) return false;
    try {
        const { getAdministratorActor } = await import('../nodes/nodeManager.js');
        const actor = await getAdministratorActor();
        if (typeof actor.recordHeartbeat === 'function') {
            await actor.recordHeartbeat();
        }
        if (typeof actor.recordPresence === 'function') {
            const { nodeSettings } = await import('../runtime/nodeState.js');
            const { presenceWorldFromConnection } = await import('./friendWorld.js');
            const { Principal } = await import('@icp-sdk/core/principal');
            const match = (nodeSettings.availableNodes || []).find((node) => node.canisterId === nodeSettings.nodeId);
            const payload = presenceWorldFromConnection({
                worldConnected: Boolean(nodeSettings.worldConnected),
                nodeType: nodeSettings.nodeType,
                nodeId: nodeSettings.nodeId || '',
                owner: nodeSettings.nodeOwnerPrincipal || match?.owner || '',
                title: match?.title || (nodeSettings.nodeType === 0 || nodeSettings.nodeType === 1 ? 'TreeHouse' : ''),
            });
            const asPrincipal = (value) => {
                try {
                    return value ? [Principal.fromText(value)] : [];
                } catch {
                    return [];
                }
            };
            await actor.recordPresence({
                ...payload,
                nodeId: asPrincipal(payload.nodeId[0]),
                owner: asPrincipal(payload.owner[0]),
            });
        }
        try {
            const { advertiseTreehouseHost } = await import('../treehouse/treehouseHostAd.js');
            await advertiseTreehouseHost();
        } catch (error) {
            log.warn('Could not advertise TreeHouse host during heartbeat:', error);
        }
        return typeof actor.recordHeartbeat === 'function' || typeof actor.recordPresence === 'function';
    } catch (error) {
        log.warn('Presence heartbeat failed:', error);
    }
    return false;
}

/**
 * Fetch friend presence.
 * @returns {Promise<*>}
 * Side effect: Calls a canister actor.
 */
export async function fetchFriendPresence() {
    if (!isAuthenticated() || !tabIsVisible()) {
        if (!isAuthenticated()) lastPresence = [];
        return lastPresence;
    }
    try {
        const { getAdministratorActor } = await import('../nodes/nodeManager.js');
        const actor = await getAdministratorActor();
        if (typeof actor.getFriendPresence !== 'function') {
            lastPresence = [];
            return lastPresence;
        }
        const rows = await actor.getFriendPresence();
        lastPresence = (rows || []).map((row) => ({
            principal: row.friend?.toText ? row.friend.toText() : String(row.friend || ''),
            lastSeenMs: lastSeenToMs(row.lastSeen),
            status: candidStatusKey(row.status),
            world: row.world,
        }));
        return lastPresence;
    } catch (error) {
        log.warn('Could not fetch friend presence:', error);
        return lastPresence;
    }
}

/**
 * Current friend presence.
 * @returns {*}
 */
export function currentFriendPresence() {
    return lastPresence;
}

/**
 * Presence for.
 * @param {string} principalText
 * @returns {*}
 */
export function presenceFor(principalText) {
    return lastPresence.find((entry) => entry.principal === principalText) || {
        principal: principalText,
        lastSeenMs: 0,
        status: 'offline',
    };
}

function stopHeartbeatTimer() {
    if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
    }
}

function startHeartbeatTimer() {
    stopHeartbeatTimer();
    if (!isAuthenticated() || !tabIsVisible()) return;
    sendHeartbeat();
    heartbeatTimer = setInterval(() => {
        if (!tabIsVisible()) {
            stopHeartbeatTimer();
            return;
        }
        sendHeartbeat();
    }, HEARTBEAT_INTERVAL_MS);
}

function onVisibilityChange() {
    if (tabIsVisible()) startHeartbeatTimer();
    else stopHeartbeatTimer();
}

/**
 * Start presence heartbeat.
 * @returns {void}
 * Side effect: Touches the DOM.
 */
export function startPresenceHeartbeat() {
    if (typeof document !== 'undefined' && !visibilityBound) {
        visibilityBound = true;
        document.addEventListener('visibilitychange', onVisibilityChange);
    }
    startHeartbeatTimer();
}

/**
 * Stop presence heartbeat.
 * @returns {void}
 */
export function stopPresenceHeartbeat() {
    stopHeartbeatTimer();
}
