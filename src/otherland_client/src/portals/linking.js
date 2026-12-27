/**
 * Same-world two-way portal links, host cleanup, and cross-node exit spawn.
 * Works on plain portal definitions so tests do not need a live scene.
 */
import * as THREE from 'three';
import { portalMatrixFromPose } from '../runtime/portalMath.js';

export const EXIT_PORTAL_DEFAULT = '';
export const EXIT_PORTAL_MANUAL = '__manual__';
export const EXIT_PORTAL_STAND_OFF = 1.15;

function asDefinition(portal) {
    return portal?.definition || portal || {};
}

export function portalDefinitions(list = []) {
    return (Array.isArray(list) ? list : []).map((item) => ({ ...asDefinition(item) }));
}

export function shortPortalId(id) {
    return String(id || '').replace(/^door-|^barrier-|^portal-/, '').slice(0, 8);
}

export function portalOptionLabel(portal) {
    const def = asDefinition(portal);
    const name = String(def.destinationLabel || '').trim() || (def.mode === 'barrier' ? 'Barrier' : 'Doorway');
    const shortId = shortPortalId(def.id);
    return shortId ? `${name} · ${shortId}` : name;
}

export function otherWorldPortals(portals = [], currentId = null) {
    return portalDefinitions(portals).filter((item) => item.id && item.id !== currentId && !item.mobile);
}

export function portalsHostedBy(portals = [], khetId = null) {
    if (!khetId) return [];
    return portalDefinitions(portals).filter((item) => item.hostKhetId === khetId);
}

export function findHostedPortal(portals = [], khetId = null) {
    return portalsHostedBy(portals, khetId)[0] || null;
}

function cloneMap(portals) {
    const map = new Map();
    for (const item of portalDefinitions(portals)) {
        if (item.id) map.set(item.id, { ...item });
    }
    return map;
}

function unlinkPartner(map, portalId) {
    const portal = map.get(portalId);
    if (!portal) return;
    const partnerId = portal.linkedPortalId;
    portal.linkedPortalId = null;
    if (!partnerId || partnerId === portalId) return;
    const partner = map.get(partnerId);
    if (partner && partner.linkedPortalId === portalId) {
        partner.linkedPortalId = null;
    }
}

/**
 * Establish a clean two-way same-world link, or clear it when partnerId is empty.
 * Previous partners of either portal are unlinked so no stale one-way links remain.
 */
export function applySameWorldLink(portals = [], portalId, partnerId = null) {
    const map = cloneMap(portals);
    const portal = map.get(portalId);
    if (!portal) return portalDefinitions(portals);

    unlinkPartner(map, portalId);
    portal.targetNodeId = null;
    portal.targetPortalId = null;

    const nextPartnerId = partnerId && partnerId !== portalId ? partnerId : null;
    if (!nextPartnerId || !map.has(nextPartnerId)) {
        return [...map.values()];
    }

    unlinkPartner(map, nextPartnerId);
    const partner = map.get(nextPartnerId);
    portal.linkedPortalId = nextPartnerId;
    partner.linkedPortalId = portalId;
    partner.targetNodeId = null;
    partner.targetPortalId = null;
    return [...map.values()];
}

export function applyCrossNodeLink(portals = [], portalId, {
    targetNodeId = null,
    targetPortalId = null,
} = {}) {
    const map = cloneMap(portals);
    const portal = map.get(portalId);
    if (!portal) return portalDefinitions(portals);
    unlinkPartner(map, portalId);
    portal.linkedPortalId = null;
    portal.targetNodeId = targetNodeId || null;
    portal.targetPortalId = targetPortalId || null;
    return [...map.values()];
}

export function removePortalDefinitions(portals = [], portalId) {
    const map = cloneMap(portals);
    unlinkPartner(map, portalId);
    map.delete(portalId);
    return [...map.values()];
}

export function removeHostedPortals(portals = [], khetId) {
    let next = portalDefinitions(portals);
    for (const hosted of portalsHostedBy(next, khetId)) {
        next = removePortalDefinitions(next, hosted.id);
    }
    return next;
}

export function resolveExitPortal(portals = [], targetPortalId = null) {
    const id = String(targetPortalId || '').trim();
    if (!id) return null;
    return portalDefinitions(portals).find((item) => item.id === id) || null;
}

/**
 * Stand in front of the exit portal, facing outward so arrival does not
 * immediately walk back through the plane. Keep the player's current height.
 */
export function exitPortalSpawnPose(portal, {
    standOff = EXIT_PORTAL_STAND_OFF,
    playerY = null,
} = {}) {
    const def = asDefinition(portal);
    const matrix = portalMatrixFromPose({
        position: def.position || [0, 1.2, 0],
        rotation: def.rotation || [0, 0, 0],
    });
    const local = new THREE.Vector3(0, 0, standOff).applyMatrix4(matrix);
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(matrix);
    const y = Number.isFinite(Number(playerY)) ? Number(playerY) : local.y;
    return {
        position: new THREE.Vector3(local.x, y, local.z),
        quaternion,
        portalId: def.id || null,
    };
}

export function candidOptionalText(value) {
    if (Array.isArray(value)) return value[0] ? String(value[0]) : null;
    if (value == null) return null;
    const text = String(value).trim();
    return text || null;
}

export function toCandidOptionalText(value) {
    const text = candidOptionalText(value);
    return text ? [text] : [];
}
