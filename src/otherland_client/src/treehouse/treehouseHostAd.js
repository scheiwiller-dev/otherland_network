/** Advertise this client's TreeHouse PeerJS id so friends can join from lists. */

import { createLogger } from '../utils/logger.js';

const log = createLogger('treehouseHostAd');

/**
 * Treehouse host advertisement.
 * @param {object} options Fields: peerId, hostingOpen, nodeType.
 * @returns {void}
 */
export function treehouseHostAdvertisement({
    peerId = '',
    hostingOpen = false,
    nodeType = 0,
} = {}) {
    const id = String(peerId || '').trim();
    const open = Boolean(id && hostingOpen && nodeType === 0);
    return { peerId: id, open };
}

/**
 * Advertise treehouse host.
 * @returns {Promise<boolean>}
 * Side effect: Calls a canister actor.
 */
export async function advertiseTreehouseHost() {
    try {
        const { getAdministratorActor } = await import('../nodes/nodeManager.js');
        const actor = await getAdministratorActor();
        if (!actor || typeof actor.recordTreehouseHost !== 'function') return false;
        const { online } = await import('../network/peermesh.js');
        const { nodeSettings } = await import('../runtime/nodeState.js');
        const payload = treehouseHostAdvertisement({
            peerId: online.ownID,
            hostingOpen: Boolean(nodeSettings.peerNetworkAllowed),
            nodeType: nodeSettings.nodeType,
        });
        await actor.recordTreehouseHost(payload.peerId, payload.open);
        return true;
    } catch (error) {
        log.warn('Could not advertise TreeHouse host:', error);
        return false;
    }
}

/**
 * Normalize friend treehouse.
 * @param {*} row
 * @returns {object}
 */
export function normalizeFriendTreehouse(row) {
    if (!row || typeof row !== 'object') return null;
    const friend = row.friend?.toText ? row.friend.toText() : String(row.friend || '').trim();
    const host = row.host || {};
    const peerId = String(host.peerId || '').trim();
    if (!friend || !peerId) return null;
    return {
        friend,
        peerId,
        open: Boolean(host.open),
    };
}

/**
 * Fetch friend treehouses.
 * @returns {Promise<Array>}
 * Side effect: Calls a canister actor.
 */
export async function fetchFriendTreehouses() {
    try {
        const { getAdministratorActor } = await import('../nodes/nodeManager.js');
        const actor = await getAdministratorActor();
        if (!actor || typeof actor.getFriendTreehouses !== 'function') return [];
        const rows = await actor.getFriendTreehouses();
        return (rows || []).map(normalizeFriendTreehouse).filter(Boolean);
    } catch (error) {
        log.warn('Could not fetch friend TreeHouses:', error);
        return [];
    }
}
