/** Floating name tags for nearby avatars, faded by distance and appearance. */

import { createLogger } from '../utils/logger.js';
import { loadAppearance, nameTagOpacity } from './appearance.js';

const log = createLogger('nameTags');

export const NAME_TAG_RANGE = 28;

const worldPositionScratch = {
    x: 0,
    y: 0,
    z: 0,
    setFromMatrixPosition(matrix) {
        const e = matrix?.elements || [];
        this.x = e[12] || 0;
        this.y = e[13] || 0;
        this.z = e[14] || 0;
        return this;
    },
};

function worldPositionOf(object) {
    if (!object) return null;
    if (typeof object.getWorldPosition === 'function') {
        object.updateMatrixWorld?.(true);
        object.getWorldPosition(worldPositionScratch);
        return { x: worldPositionScratch.x || 0, y: worldPositionScratch.y || 0, z: worldPositionScratch.z || 0 };
    }
    const position = object.position;
    if (!position) return null;
    return { x: position.x || 0, y: position.y || 0, z: position.z || 0 };
}

/**
 * Nearby name tags.
 * @param {Array} players
 * @param {Array} localPos
 * @param {*} range
 * @returns {boolean}
 */
export function nearbyNameTags(players, localPos, range = NAME_TAG_RANGE) {
    const origin = localPos || { x: 0, y: 0, z: 0 };
    return (players || []).filter((player) => {
        if (!player || !player.position) return false;
        const dx = (player.position.x || 0) - (origin.x || 0);
        const dz = (player.position.z || 0) - (origin.z || 0);
        return Math.hypot(dx, dz) <= range;
    });
}

/**
 * Whos here summary.
 * @param {Array} players
 * @returns {string}
 */
export function whosHereSummary(players) {
    const list = players || [];
    if (!list.length) return 'Nobody else is here';
    if (list.length === 1) return '1 person here';
    return `${list.length} people here`;
}

/** Stable identity for a peer entry: IC principal when known, otherwise the map key. */
export function presenceIdentity(id, peerPrincipals) {
    if (id == null || id === '') return '';
    const mapped = peerPrincipals?.get?.(id);
    return mapped ? String(mapped) : String(id);
}

function presencePosition(id, online) {
    const mesh = online?.remoteAvatars?.get?.(id)?.mesh;
    if (mesh?.position) return mesh.position;
    return online?.latestPositions?.get?.(id)?.position || null;
}

function activePrincipalSet(online, activePrincipals) {
    if (activePrincipals) return new Set([...activePrincipals].map(String));
    if (online?.sessionPrincipals instanceof Set) return online.sessionPrincipals;
    return null;
}

function isActiveIdentity(id, identity, active) {
    if (!active) return true;
    return active.has(identity) || active.has(String(id));
}

/**
 * Unique remote players for name tags and `#whos-here`.
 * Duplicate PeerJS retries and principal-keyed canister entries collapse to one identity.
 */
export function collectPresencePlayers(online = {}, { activePrincipals = null } = {}) {
    const peerPrincipals = online.peerPrincipals;
    const active = activePrincipalSet(online, activePrincipals);
    const ids = new Set();
    for (const id of online.latestPositions?.keys?.() || []) ids.add(id);
    for (const id of online.connectedPeers?.keys?.() || []) ids.add(id);
    for (const id of online.remoteAvatars?.keys?.() || []) ids.add(id);

    const byIdentity = new Map();
    for (const id of ids) {
        const identity = presenceIdentity(id, peerPrincipals);
        if (!identity || !isActiveIdentity(id, identity, active)) continue;
        const position = presencePosition(id, online) || { x: 0, y: 0, z: 0 };
        const label = online.peerLabels?.get(id) || online.peerLabels?.get(identity) || identity;
        const friend = Boolean(online.friendPrincipals?.has(identity));
        const next = { id: identity, peerId: id, label, position, friend };
        const existing = byIdentity.get(identity);
        if (!existing) {
            byIdentity.set(identity, next);
            continue;
        }
        const existingMesh = Boolean(online.remoteAvatars?.get(existing.peerId)?.mesh);
        const nextMesh = Boolean(online.remoteAvatars?.get(id)?.mesh);
        const preferNext = (!existingMesh && nextMesh)
            || (existing.peerId === identity && id !== identity);
        if (preferNext) byIdentity.set(identity, next);
    }
    return [...byIdentity.values()];
}

function projectToScreen(position, camera, width, height) {
    if (!camera || !position) return null;
    const vector = position.clone ? position.clone() : position;
    if (typeof vector.project !== 'function') return null;
    vector.project(camera);
    if (vector.z > 1) return null;
    return {
        x: (vector.x * 0.5 + 0.5) * width,
        y: (-vector.y * 0.5 + 0.5) * height,
    };
}

/**
 * Update name tags.
 * @returns {Promise<*>}
 * Side effect: Touches the DOM.
 */
export async function updateNameTags() {
    if (typeof document === 'undefined') return;
    const layer = document.getElementById('nameTags');
    const here = document.getElementById('whos-here');
    if (!layer) return;
    try {
        const { online } = await import('../network/peermesh.js');
        const { viewerState } = await import('../runtime/sceneContext.js');
        const { avatarState } = await import('./avatar.js');
        const { user } = await import('../runtime/userState.js');
        const local = worldPositionOf(viewerState.playerRig)
            || worldPositionOf(avatarState.avatarMesh)
            || { x: 0, y: 0, z: 0 };
        const players = collectPresencePlayers(online);
        const look = loadAppearance();
        if (!look.nametag || viewerState.sceneEditorActive) {
            layer.innerHTML = '';
            if (here) here.textContent = whosHereSummary(players);
            return;
        }
        const nearby = nearbyNameTags(players, local);
        layer.innerHTML = '';
        const width = viewerState.renderer?.domElement?.clientWidth || window.innerWidth;
        const height = viewerState.renderer?.domElement?.clientHeight || window.innerHeight;
        for (const player of nearby) {
            const screen = projectToScreen(player.position, viewerState.camera, width, height);
            if (!screen) continue;
            const tag = document.createElement('div');
            tag.className = player.friend ? 'name-tag is-friend' : 'name-tag';
            tag.textContent = player.label;
            const dx = (player.position.x || 0) - (local.x || 0);
            const dz = (player.position.z || 0) - (local.z || 0);
            tag.style.opacity = String(nameTagOpacity(Math.hypot(dx, dz)));
            tag.style.left = `${screen.x}px`;
            tag.style.top = `${screen.y}px`;
            layer.appendChild(tag);
        }
        if (here) {
            here.textContent = whosHereSummary(players);
            here.title = players.map((player) => player.label).join(', ');
        }
        void user;
    } catch (error) {
        log.warn('Could not update name tags:', error);
    }
}
