/**
 * Read-only lookup of a destination world's portals for the Exit Portal picker.
 * Results are cached so opening the inspector does not spam queries.
 */
import { CANISTER_CACHE_TTL_MS, createTtlCache } from '../nodes/cycleGuards.js';
import { isCanisterId } from '../nodes/canisterId.js';
import { portalFromCanister } from './persist.js';
import { portalDefinitions } from './linking.js';

const destinationPortalCache = new Map();

function cacheFor(nodeId) {
    const key = String(nodeId || '');
    if (!destinationPortalCache.has(key)) {
        destinationPortalCache.set(key, createTtlCache(CANISTER_CACHE_TTL_MS));
    }
    return destinationPortalCache.get(key);
}

/**
 * Invalidate destination portal cache.
 * @param {string} nodeId
 * @returns {*}
 */
export function invalidateDestinationPortalCache(nodeId = null) {
    if (!nodeId) {
        destinationPortalCache.clear();
        return;
    }
    destinationPortalCache.delete(String(nodeId));
}

function normalizeRemotePortals(list = []) {
    return portalDefinitions(list)
        .map((item) => (item.portalId && !item.id ? portalFromCanister(item) : item))
        .filter((item) => item?.id && !item.mobile);
}

/**
 * Query destination portals.
 * @param {string} targetNodeId
 * @param {object} options Fields: currentNodeId, currentPortals, peerPortals, loadLocalTreehouse, getActorForNode, now.
 * @returns {Promise<void>}
 */
export async function queryDestinationPortals(targetNodeId, {
    currentNodeId = null,
    currentPortals = [],
    peerPortals = [],
    loadLocalTreehouse = null,
    getActorForNode = null,
    now = Date.now(),
} = {}) {
    const nodeId = String(targetNodeId || '').trim();
    if (!nodeId) return { ok: true, portals: [], source: 'none' };

    if (currentNodeId && String(currentNodeId) === nodeId) {
        return { ok: true, portals: normalizeRemotePortals(currentPortals), source: 'current' };
    }

    const cache = cacheFor(nodeId);
    const cached = cache.get(now);
    if (cached !== undefined) return cached;

    try {
        const result = await cache.load(async () => {
            if (nodeId === 'TreeHouse') {
                if (typeof loadLocalTreehouse === 'function') {
                    return {
                        ok: true,
                        portals: normalizeRemotePortals(loadLocalTreehouse() || []),
                        source: 'treehouse',
                    };
                }
                if (Array.isArray(peerPortals) && peerPortals.length) {
                    return { ok: true, portals: normalizeRemotePortals(peerPortals), source: 'peer' };
                }
                return { ok: false, portals: [], source: 'unreachable', error: 'TreeHouse portals are not available right now.' };
            }

            if (!isCanisterId(nodeId) || typeof getActorForNode !== 'function') {
                return { ok: false, portals: [], source: 'unreachable', error: 'Destination node cannot be queried right now.' };
            }

            const actor = await getActorForNode(nodeId);
            if (!actor?.getPortals) {
                return { ok: false, portals: [], source: 'unreachable', error: 'Destination node cannot list portals.' };
            }
            const remote = await actor.getPortals();
            if (!remote) {
                return { ok: false, portals: [], source: 'unreachable', error: 'Destination node cannot list portals.' };
            }
            return {
                ok: true,
                portals: normalizeRemotePortals((remote || []).map((item) => portalFromCanister(item) || item)),
                source: 'query',
            };
        }, now);
        return result;
    } catch (error) {
        cache.invalidate();
        return {
            ok: false,
            portals: [],
            source: 'unreachable',
            error: error?.message || 'Destination node cannot be queried right now.',
        };
    }
}
