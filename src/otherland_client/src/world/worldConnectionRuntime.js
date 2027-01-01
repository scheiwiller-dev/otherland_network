/** Apply Registry / TreeHouse / Node connection changes to live client state. */
import { nodeSettings } from '../runtime/nodeState.js';
import { rememberVisitedTreehouse } from '../treehouse/visitedTreehouses.js';
import {
    connectButtonLabel,
    snapshotFromSettings,
    transitionConnection,
} from './worldConnection.js';
import { createLogger } from '../utils/logger.js';
import { showTopBarError } from '../ui/topBarStatus.js';

const log = createLogger('worldConnectionRuntime');

function currentSnapshot() {
    return snapshotFromSettings({
        worldConnected: Boolean(nodeSettings.worldConnected),
        nodeType: nodeSettings.nodeType,
        nodeId: nodeSettings.nodeId,
        remotePeerId: nodeSettings.remotePeerId,
    });
}

async function refreshConnectionUi() {
    try {
        const { renderWorldLists } = await import('../ui/worldLists.js');
        renderWorldLists();
    } catch (error) {
        log.warn('Could not refresh world lists', error);
    }
    try {
        const { refreshWorldLifecycleButtons } = await import('../ui/worldLifecycleUi.js');
        refreshWorldLifecycleButtons();
    } catch { /* lifecycle UI may not be ready */ }
    try {
        const { refreshAppTopbar } = await import('../ui/appTopbar.js');
        refreshAppTopbar();
    } catch { /* top bar may not be ready */ }
}

async function flushPendingWorldState() {
    try {
        const { flushWorldState } = await import('../interactions/worldStateRuntime.js');
        const result = await flushWorldState();
        if (result && result.ok === false) {
            showTopBarError(result.error ? `Could not save world state: ${result.error}` : 'Could not save world state.');
        }
    } catch (error) {
        log.warn('Could not flush pending world state', error);
        showTopBarError('Could not save world state.');
    }
}

async function leavePreviousWorld(previous) {
    if (!previous?.worldConnected) return;
    await flushPendingWorldState();
    if (previous.nodeType === 2 || previous.nodeType === 3) {
        try {
            const { leaveNetworkSession } = await import('../network/networkSession.js');
            await leaveNetworkSession();
        } catch (error) {
            log.warn('Could not leave the previous node session', error);
        }
    }
    if (previous.nodeType === 1) {
        try {
            const { online } = await import('../network/peermesh.js');
            online.quickConnect = false;
            if (previous.peerId && online.connectedPeers?.has(previous.peerId)) {
                online.removeConnection(previous.peerId);
            }
            online.remoteID = '';
        } catch (error) {
            log.warn('Could not leave the previous TreeHouse peer', error);
        }
    }
}

function hideWorldActionButtons() {
    if (typeof document === 'undefined') return;
    const enterNode = document.getElementById('enter-node-btn');
    const editNode = document.getElementById('edit-node-btn');
    const nodeSettingsBtn = document.getElementById('node-settings-btn');
    const enterFriends = document.getElementById('enter-friends-treehouse');
    if (enterNode) enterNode.style.display = 'none';
    if (editNode) editNode.style.display = 'none';
    if (nodeSettingsBtn) nodeSettingsBtn.style.display = 'none';
    if (enterFriends) enterFriends.style.display = 'none';
}

/**
 * Current world connection.
 * @returns {*}
 */
export function currentWorldConnection() {
    return currentSnapshot();
}

/**
 * World connect label.
 * @param {*} connected
 * @returns {*}
 */
export function worldConnectLabel(connected) {
    return connectButtonLabel(connected);
}

/**
 * Disconnect active world.
 * @returns {Promise<*>}
 */
export async function disconnectActiveWorld() {
    const previous = currentSnapshot();
    await flushPendingWorldState();
    await leavePreviousWorld(previous);
    nodeSettings.worldConnected = false;
    nodeSettings.remotePeerId = null;
    nodeSettings.remoteTreehouseLabel = null;
    nodeSettings.nodeType = 0;
    nodeSettings.nodeId = 'TreeHouse';
    nodeSettings.displayNodeConfig?.();
    hideWorldActionButtons();
    try {
        const { online } = await import('../network/peermesh.js');
        online.applyNodePeerRole?.();
    } catch { /* peer may not be open */ }
    await refreshConnectionUi();
    return currentSnapshot();
}

async function applyConnectedState(next) {
    nodeSettings.worldConnected = true;
    nodeSettings.remotePeerId = next.peerId || null;
    if (next.nodeType !== 1) nodeSettings.remoteTreehouseLabel = null;
    await nodeSettings.changeNode({
        type: next.nodeType,
        id: next.nodeId,
        owner: next.nodeType === 3 || next.nodeType === 2 ? nodeSettings.nodeOwnerPrincipal : undefined,
    });
    nodeSettings.worldConnected = true;
}

/**
 * Connect own treehouse world.
 * @returns {Promise<*>}
 */
export async function connectOwnTreehouseWorld() {
    const { previous, next, switched } = transitionConnection(currentSnapshot(), {
        type: 'connect-own-treehouse',
    });
    if (switched) await leavePreviousWorld(previous);
    await applyConnectedState(next);
    await refreshConnectionUi();
    return currentSnapshot();
}

/**
 * Connect remote treehouse world.
 * @param {string} peerId
 * @param {object} options Fields: label.
 * @returns {Promise<void>}
 */
export async function connectRemoteTreehouseWorld(peerId, { label } = {}) {
    const id = String(peerId || '').trim();
    if (!id) return currentSnapshot();
    const { previous, next, switched } = transitionConnection(currentSnapshot(), {
        type: 'connect-remote-treehouse',
        peerId: id,
    });
    if (switched) await leavePreviousWorld(previous);
    try {
        const { online } = await import('../network/peermesh.js');
        online.remoteID = id;
        online.quickConnect = true;
        online.resetInviteDownloadState?.();
        await applyConnectedState(next);
        try {
            const { applyRemoteLifecycle } = await import('./worldRuntime.js');
            applyRemoteLifecycle({ phase: 'live', ejectAt: 0 });
        } catch { /* lifecycle module may not be ready */ }
        online.joinRemoteTreehouse();
    } catch (error) {
        log.warn('Could not join remote TreeHouse', error);
        showTopBarError('Could not join that TreeHouse.');
        await applyConnectedState(next);
    }
    const visitLabel = label || nodeSettings.nodeOwner || `TreeHouse ${id.slice(0, 8)}`;
    nodeSettings.remoteTreehouseLabel = visitLabel;
    rememberVisitedTreehouse({
        peerId: id,
        label: visitLabel,
        lastVisitedAt: Date.now(),
        ownerPrincipal: nodeSettings.nodeOwnerPrincipal || '',
        ownerUsername: nodeSettings.nodeOwnerUsername || '',
    });
    await refreshConnectionUi();
    return currentSnapshot();
}

/**
 * Connect network node world.
 * @param {*} node
 * @returns {Promise<*>}
 */
export async function connectNetworkNodeWorld(node) {
    const canisterId = String(node?.canisterId || node?.id || '').trim();
    if (!canisterId) return currentSnapshot();
    const owned = Boolean(node?.owned);
    const { previous, next, switched } = transitionConnection(currentSnapshot(), {
        type: 'connect-node',
        canisterId,
        owned,
    });
    if (switched) await leavePreviousWorld(previous);
    nodeSettings.nodeOwnerPrincipal = node?.owner || nodeSettings.nodeOwnerPrincipal || null;
    await nodeSettings.changeNode({
        type: next.nodeType,
        id: canisterId,
        owner: node?.owner,
        title: node?.title,
    });
    nodeSettings.worldConnected = true;
    await refreshConnectionUi();
    return currentSnapshot();
}

/**
 * Toggle treehouse connection.
 * @param {number} entry
 * @returns {Promise<*>}
 */
export async function toggleTreehouseConnection(entry) {
    const snapshot = currentSnapshot();
    const connected = entry?.kind === 'own'
        ? snapshot.worldConnected && snapshot.nodeType === 0
        : snapshot.worldConnected && snapshot.nodeType === 1 && snapshot.peerId === entry?.peerId;
    if (connected) return disconnectActiveWorld();
    if (entry?.kind === 'own') return connectOwnTreehouseWorld();
    return connectRemoteTreehouseWorld(entry?.peerId, { label: entry?.label });
}

/**
 * Toggle node connection.
 * @param {*} node
 * @returns {Promise<*>}
 */
export async function toggleNodeConnection(node) {
    const snapshot = currentSnapshot();
    if (snapshot.worldConnected && snapshot.nodeId === node?.canisterId && (snapshot.nodeType === 2 || snapshot.nodeType === 3)) {
        return disconnectActiveWorld();
    }
    return connectNetworkNodeWorld(node);
}
