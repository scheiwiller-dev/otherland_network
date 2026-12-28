/** Pure co-builder rules: who may edit, and soft per-object locks. */
import { roleCanBuild, roleCanManageWorld } from '../nodes/nodeRoles.js';

export function canJoinEditSession({ nodeType = 0, role = 'owner', phase = 'editing' } = {}) {
    if (nodeType === 0 || nodeType === 2) return phase !== 'live';
    return phase === 'editing' && roleCanBuild(role);
}

export function canApplyEditDelta(role) {
    return roleCanBuild(role);
}

export function canPublishLive(role, nodeType = 3) {
    if (nodeType === 0 || nodeType === 2) return true;
    return roleCanManageWorld(role);
}

export function claimObjectLock(locks = {}, objectId, peer) {
    if (!objectId || !peer?.id) return locks;
    const current = locks[objectId];
    if (current && current.peerId !== peer.id) return locks;
    return {
        ...locks,
        [objectId]: { peerId: peer.id, name: peer.name || peer.id },
    };
}

export function releasePeerLocks(locks = {}, peerId) {
    const next = {};
    for (const [objectId, lock] of Object.entries(locks)) {
        if (lock.peerId !== peerId) next[objectId] = lock;
    }
    return next;
}

export function lockOwner(locks = {}, objectId) {
    return locks[objectId] || null;
}
