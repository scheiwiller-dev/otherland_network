/** Join and leave a user-node network session, including role refresh. */

import { nodeSettings } from '../runtime/nodeState.js';
import { isCanisterId } from '../nodes/canisterId.js';
import { createLogger } from '../utils/logger.js';
import { withRetry } from '../utils/retry.js';
import { joinSessionErrorMessage } from '../utils/nodeResult.js';
import {
    clearTopBarProgress,
    showTopBarError,
    showTopBarProgress,
} from '../ui/topBarStatus.js';

const log = createLogger('networkSession');

let joinedNodeId = null;
let unloadBound = false;

/**
 * Return whether the node type is a live user node (own or visited).
 * @param {number} nodeType nodeSettings.nodeType value.
 * @returns {boolean}
 */
export function isNetworkNodeType(nodeType = nodeSettings.nodeType) {
    return nodeType === 2 || nodeType === 3;
}

/**
 * Return the user-node id of the current joined session, or null.
 * @returns {string|null}
 */
export function currentJoinedNodeId() {
    return joinedNodeId;
}

/**
 * Join the current user node, unwrap joinSession, and open PeerJS.
 * @returns {Promise<*|null>} Joined principal, or null when no network node is selected.
 * Side effect: Calls user_node.joinSession, updates #app-topbar-center, and opens the PeerJS mesh.
 */
export async function joinNetworkSession() {
    if (!isNetworkNodeType() || !isCanisterId(nodeSettings.nodeId)) {
        return null;
    }
    const { getUserNodeActor, joinNetworkSession: join } = await import('../nodes/nodeManager.js');
    const actor = await getUserNodeActor();
    if (!actor) return null;
    const principal = await withRetry(() => join());
    joinedNodeId = nodeSettings.nodeId;
    try {
        const { online } = await import('./peermesh.js');
        await online.openPeerForNetwork();
    } catch (error) {
        log.warn('Could not open PeerJS for the node session:', error);
    }
    bindUnloadCleanup();
    return principal;
}

/**
 * Leave the current user-node session when one is joined.
 * @returns {Promise<void>}
 * Side effect: Calls user_node.leaveSession.
 */
export async function leaveNetworkSession() {
    if (!joinedNodeId) return;
    const leavingId = joinedNodeId;
    joinedNodeId = null;
    try {
        const { leaveNetworkSession: leave } = await import('../nodes/nodeManager.js');
        await leave();
        log.info('Left network session', leavingId);
    } catch (error) {
        log.warn('Could not leave network session:', error);
    }
}

/**
 * Refresh node role.
 * @returns {Promise<*>}
 * Side effect: Calls a canister actor.
 */
export async function refreshNodeRole() {
    const { roleCanBuild, roleCanInteract, roleCanManageWorld, roleCanModerate, roleKey } = await import('../nodes/nodeRoles.js');
    if (nodeSettings.nodeType === 0) {
        nodeSettings.nodeRole = 'owner';
        nodeSettings.canBuild = true;
        nodeSettings.canModerate = true;
        nodeSettings.canManageWorld = true;
        nodeSettings.canInteract = true;
        return nodeSettings;
    }
    if (nodeSettings.nodeType === 1) {
        const { user } = await import('../runtime/userState.js');
        const guest = user.getUserPrincipal() === '2vxsx-fae';
        nodeSettings.nodeRole = guest ? 'guest' : 'user';
        nodeSettings.canBuild = false;
        nodeSettings.canModerate = false;
        nodeSettings.canManageWorld = false;
        nodeSettings.canInteract = !guest;
        return nodeSettings;
    }
    nodeSettings.canBuild = nodeSettings.nodeType === 2;
    nodeSettings.canModerate = nodeSettings.nodeType === 2;
    nodeSettings.canManageWorld = nodeSettings.nodeType === 2;
    nodeSettings.canInteract = true;
    if (!isNetworkNodeType()) return nodeSettings;
    try {
        const { getAdministratorActor } = await import('../nodes/nodeManager.js');
        const actor = await getAdministratorActor();
        const owner = nodeSettings.nodeOwnerPrincipal
            || (nodeSettings.availableNodes || []).find((node) => node.canisterId === nodeSettings.nodeId)?.owner;
        if (!owner || !actor.getMyNodeRole) {
            return nodeSettings;
        }
        const { Principal } = await import('@icp-sdk/core/principal');
        const role = await actor.getMyNodeRole(Principal.fromText(owner));
        const key = roleKey(role);
        nodeSettings.nodeRole = nodeSettings.nodeType === 2 ? 'owner' : key;
        nodeSettings.canBuild = nodeSettings.nodeType === 2 || roleCanBuild(key);
        nodeSettings.canModerate = nodeSettings.nodeType === 2 || roleCanModerate(key);
        nodeSettings.canManageWorld = nodeSettings.nodeType === 2 || roleCanManageWorld(key);
        nodeSettings.canInteract = nodeSettings.nodeType === 2 || roleCanInteract(key);
    } catch (error) {
        log.warn('Could not refresh node role:', error);
    }
    return nodeSettings;
}

function bindUnloadCleanup() {
    if (unloadBound || typeof window === 'undefined') return;
    unloadBound = true;
    const cleanup = () => {
        import('../interactions/worldStateRuntime.js').then(({ flushWorldState }) => flushWorldState()).catch(() => {});
        if (!joinedNodeId) return;
        leaveNetworkSession();
    };
    window.addEventListener('pagehide', cleanup);
    window.addEventListener('beforeunload', cleanup);
}

/**
 * Ensure network session.
 * @returns {Promise<*|null>}
 * Side effect: Updates #app-topbar-center status.
 */
export async function ensureNetworkSession() {
    if (!isNetworkNodeType()) {
        await leaveNetworkSession();
        return null;
    }
    if (joinedNodeId && joinedNodeId !== nodeSettings.nodeId) {
        await leaveNetworkSession();
    }
    try {
        showTopBarProgress({ id: 'node-session', label: 'Joining node…' });
        const principal = await joinNetworkSession();
        await refreshNodeRole();
        clearTopBarProgress('node-session');
        return principal;
    } catch (error) {
        log.error('Failed to join network session:', error);
        clearTopBarProgress('node-session');
        const message = joinSessionErrorMessage(error);
        showTopBarError(message);
        const { showNoticeDialog } = await import('../ui/dialogs.js');
        await showNoticeDialog({
            title: 'Node session',
            message,
        });
        return null;
    }
}
