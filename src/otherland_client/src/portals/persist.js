/**
 * Persist portal definitions to TreeHouse storage or a user-node canister.
 * Mobile gun portals are session-only and are stripped before save.
 */
import { loadTreehousePortals, saveTreehousePortals } from '../storage/treehouseStore.js';
import { normalizePortalDefinition } from './definition.js';
import { candidOptionalText, toCandidOptionalText } from './linking.js';

function stored(list = []) {
    return (Array.isArray(list) ? list : [])
        .map((item) => normalizePortalDefinition(item))
        .filter((item) => item.id && !item.mobile);
}

/**
 * Portal to canister.
 * @param {*} portal
 * @returns {object}
 */
export function portalToCanister(portal) {
    const item = normalizePortalDefinition(portal.definition || portal);
    return {
        portalId: item.id,
        mode: item.mode,
        destinationMode: item.destinationMode,
        position: item.position,
        rotation: item.rotation,
        openRange: item.openRange,
        closeRange: item.closeRange,
        linkedPortalId: item.linkedPortalId || '',
        targetNodeId: item.targetNodeId || '',
        targetPortalId: toCandidOptionalText(item.targetPortalId),
        destinationLabel: item.destinationLabel || '',
        windowWidth: Number(item.windowWidth) > 0 ? Number(item.windowWidth) : 1.6,
        windowHeight: Number(item.windowHeight) > 0 ? Number(item.windowHeight) : 2.4,
        windowOffset: item.windowOffset || [0, 0, 0],
        hostKhetId: item.hostKhetId || '',
    };
}

/**
 * Portal from canister.
 * @param {object} raw
 * @returns {*|null}
 */
export function portalFromCanister(raw) {
    if (!raw) return null;
    return normalizePortalDefinition({
        id: raw.portalId,
        mode: raw.mode,
        destinationMode: raw.destinationMode,
        position: raw.position,
        rotation: raw.rotation,
        openRange: raw.openRange,
        closeRange: raw.closeRange,
        linkedPortalId: raw.linkedPortalId || null,
        targetNodeId: raw.targetNodeId || null,
        targetPortalId: candidOptionalText(raw.targetPortalId),
        destinationLabel: raw.destinationLabel,
        windowWidth: raw.windowWidth,
        windowHeight: raw.windowHeight,
        windowOffset: raw.windowOffset,
        hostKhetId: raw.hostKhetId || null,
    });
}

/**
 * Load portals for node.
 * @param {object} options Fields: nodeType, storage, peerPortals, getActor.
 * @returns {Promise<void>}
 */
export async function loadPortalsForNode({
    nodeType,
    storage = globalThis.localStorage,
    peerPortals = [],
    getActor = null,
} = {}) {
    if (nodeType === 0) return stored(loadTreehousePortals(storage));
    if (nodeType === 1) return stored(peerPortals);
    if (typeof getActor === 'function') {
        try {
            const actor = await getActor();
            if (actor?.getPortals) {
                const remote = await actor.getPortals();
                return stored((remote || []).map(portalFromCanister));
            }
        } catch {
            return [];
        }
    }
    return [];
}

/**
 * Persist portals for node.
 * @param {Array} portals
 * @param {object} options Fields: nodeType, canBuild, storage, getActor.
 * @returns {Promise<void>}
 */
export async function persistPortalsForNode(portals, {
    nodeType,
    canBuild = false,
    storage = globalThis.localStorage,
    getActor = null,
} = {}) {
    const list = stored(portals);
    if (nodeType === 0) {
        saveTreehousePortals(list, storage);
        return { ok: true, portals: list };
    }
    const canWrite = nodeType === 2 || (nodeType === 3 && canBuild);
    if (!canWrite) return { ok: true, portals: list, skipped: true };
    if (typeof getActor !== 'function') return { ok: false, error: 'Not connected to a node' };
    try {
        const actor = await getActor();
        if (!actor?.setPortals) return { ok: false, error: 'This node cannot store portals yet.' };
        const result = await actor.setPortals(list.map(portalToCanister));
        if (result && typeof result === 'object' && 'err' in result) return { ok: false, error: result.err };
        return { ok: true, portals: list };
    } catch (error) {
        return { ok: false, error: error?.message || 'Failed to save portals' };
    }
}
