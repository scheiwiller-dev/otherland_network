import { nodeSettings } from '../runtime/nodeState.js';
import { viewerState } from '../runtime/sceneContext.js';
import { canApplyEditDelta, claimObjectLock, lockOwner, releasePeerLocks } from './cobuild.js';

const builders = new Map();
let locks = {};
let selfId = 'local';

/**
 * Co build state.
 * @returns {object}
 */
export function coBuildState() {
    return {
        builders: [...builders.values()],
        locks: { ...locks },
    };
}

/**
 * Set co build self.
 * @param {string} id
 * @returns {void}
 */
export function setCoBuildSelf(id) {
    selfId = id || 'local';
}

function renderList() {
    const list = document.getElementById('scene-editor-cobuilders');
    if (!list) return;
    const people = [...builders.values()];
    list.textContent = people.length
        ? `Co-builders: ${people.map((person) => person.name).join(', ')}`
        : 'Co-builders: just you';
}

/**
 * Note builder.
 * @param {string} peer
 * @returns {*}
 */
export function noteBuilder(peer) {
    if (!peer?.id || peer.id === selfId) return;
    builders.set(peer.id, { id: peer.id, name: peer.name || peer.id });
    renderList();
}

/**
 * Forget builder.
 * @param {string} peerId
 * @returns {void}
 */
export function forgetBuilder(peerId) {
    builders.delete(peerId);
    locks = releasePeerLocks(locks, peerId);
    renderList();
}

/**
 * Local lock.
 * @param {string} objectId
 * @returns {*|null}
 */
export function localLock(objectId) {
    const owner = lockOwner(locks, objectId);
    if (owner && owner.peerId !== selfId) return owner;
    locks = claimObjectLock(locks, objectId, { id: selfId, name: 'You' });
    import('../network/peermesh.js').then(({ online }) => {
        online?.send?.('edit-lock', { objectId, peerId: online.ownID || selfId, name: 'Builder' });
    }).catch(() => {});
    return null;
}

/**
 * Local unlock.
 * @param {string} objectId
 * @returns {void}
 */
export function localUnlock(objectId) {
    if (objectId) delete locks[objectId];
    import('../network/peermesh.js').then(({ online }) => {
        online?.send?.('edit-unlock', { objectId, peerId: online.ownID || selfId });
    }).catch(() => {});
}

/**
 * Remote lock.
 * @param {string} message
 * @returns {void}
 */
export function remoteLock(message = {}) {
    locks = claimObjectLock(locks, message.objectId, { id: message.peerId, name: message.name });
}

/**
 * Remote unlock.
 * @param {string} message
 * @returns {void}
 */
export function remoteUnlock(message = {}) {
    if (locks[message.objectId]?.peerId === message.peerId) delete locks[message.objectId];
}

/**
 * Broadcast edit delta.
 * @param {*} delta
 * @returns {*}
 */
export function broadcastEditDelta(delta) {
    if (!viewerState.sceneEditorActive) return;
    if (!canApplyEditDelta(nodeSettings.nodeRole || (nodeSettings.nodeType === 0 ? 'owner' : 'user'))) return;
    import('../network/peermesh.js').then(({ online }) => {
        online?.send?.('edit-delta', delta);
    }).catch(() => {});
}

/**
 * Apply remote delta.
 * @param {*} delta
 * @returns {void}
 */
export function applyRemoteDelta(delta = {}) {
    if (!canApplyEditDelta(nodeSettings.nodeRole || 'owner')) return false;
    if (delta.kind === 'atmosphere') {
        import('../runtime/environment.js').then(({ applyEnvironmentSettings }) => {
            applyEnvironmentSettings(delta.value);
        }).catch(() => {});
        return true;
    }
    return Boolean(delta.kind);
}

/**
 * Pulse presence.
 * @returns {*}
 */
export function pulsePresence() {
    if (!viewerState.sceneEditorActive) return;
    const camera = viewerState.camera;
    import('../network/peermesh.js').then(({ online }) => {
        online?.send?.('edit-presence', {
            id: online.ownID || selfId,
            name: 'Builder',
            position: camera ? [camera.position.x, camera.position.y, camera.position.z] : [0, 1.6, 0],
        });
    }).catch(() => {});
    renderList();
}
