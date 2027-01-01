/** ICP actors, accessible canisters, and the Network Nodes list refresh. */

import { Actor, HttpAgent } from '@icp-sdk/core/agent';
import { idlFactory as administratorIdlFactory } from '../bindings/administrator/administrator.did.js';
import { idlFactory as userNodeIdlFactory } from '../bindings/user_node/user_node.did.js';
import { isCanisterId } from './canisterId.js';
import { user, authState, getIdentity } from '../runtime/userState.js';
import { nodeSettings } from '../runtime/nodeState.js';
import { syncPendingUsername } from '../identity/usernameSync.js';
import { CANISTER_IDS } from './canisterIds.js';
import { ADMINISTRATOR_CALL_TIMEOUT_MS, ADMINISTRATOR_UNREACHABLE, httpAgentOptions, withTimeout } from '../network/network.js';
import { clearNetworkStatus, reportAdministratorUnavailable } from '../network/networkStatus.js';
import { applyOwnNodeCycles, ownedCanisterIds } from './ownedNodes.js';
import { nodeDirectoryRow } from './directory/nodeDirectory.js';
import { showNoticeDialog } from '../ui/dialogs.js';
import { createLogger } from '../utils/logger.js';
import { CANISTER_CACHE_TTL_MS, createTtlCache } from './cycleGuards.js';
import {
    activeDirectoryCanisterId,
    getActiveDirectory,
    isBuiltinDirectoryActive,
    updateCustomDirectory,
} from './directory/directoryRegistry.js';
import {
    createOpenDirectoryActor,
    fetchDirectoryInfo,
    listDirectoryNodes,
    optionalNat,
    optionalText,
} from './directory/openDirectory.js';
import {
    DIRECTORY_PAGE_SIZE,
    fetchAllDirectoryPages,
    normalizeDirectoryPage,
} from './directory/directoryPage.js';
import { unwrapNodeResult } from '../utils/nodeResult.js';

const log = createLogger('nodeManager');
const accessibleCanistersCache = createTtlCache(CANISTER_CACHE_TTL_MS);

/**
 * Invalidate accessible canisters cache.
 * @returns {void}
 */
export function invalidateAccessibleCanistersCache() {
    accessibleCanistersCache.invalidate();
}

export { nodeSettings };

async function refreshKhetTable() {
    const { updateKhetTable } = await import('../khet/uiTable.js');
    await updateKhetTable();
}

let administratorAgentInstance = null;
let administratorActor = null;
let administratorAgentPrincipal = null;
let administratorAgentReady = null;

let userNodeAgentInstance = null;
let userNodeActor = null;
let userNodeAgentPrincipal = null;
let userNodeActorCanisterId = null;
let userNodeAgentReady = null;

let ownNodeActor = null;
let ownNodeActorId = null;
let ownNodeActorPrincipal = null;

/** Drop cached agents/actors so the next get*Actor() rebuilds with current identity/node. */
export function invalidateActors() {
    administratorAgentInstance = null;
    administratorActor = null;
    administratorAgentPrincipal = null;
    administratorAgentReady = null;
    userNodeAgentInstance = null;
    userNodeActor = null;
    userNodeAgentPrincipal = null;
    userNodeActorCanisterId = null;
    userNodeAgentReady = null;
    ownNodeActor = null;
    ownNodeActorId = null;
    ownNodeActorPrincipal = null;
    accessibleCanistersCache.invalidate();
}

async function createAgent(identity) {
    const options = httpAgentOptions(identity);
    // HttpAgent.create waits for a local root-key fetch when the cookie has none.
    const agent = options.shouldFetchRootKey
        ? await withTimeout(HttpAgent.create(options), ADMINISTRATOR_CALL_TIMEOUT_MS, ADMINISTRATOR_UNREACHABLE)
        : await HttpAgent.create(options);
    if (options.shouldFetchRootKey) {
        log.info('Root key fetched successfully');
    }
    return agent;
}

function currentPrincipalText() {
    const identity = getIdentity();
    return identity ? identity.getPrincipal().toText() : null;
}

// Initialize administrator agent actor with user identity
/**
 * Return a cached Administrator actor for the current identity.
 * @returns {Promise<object>}
 * Side effect: Creates an HttpAgent and fetches the local root key when needed.
 */
export async function getAdministratorActor() {
    await authState.ready;

    if (!CANISTER_IDS.ADMINISTRATOR) {
        throw new Error(ADMINISTRATOR_UNREACHABLE);
    }

    const principalText = currentPrincipalText();
    if (administratorAgentInstance && administratorAgentPrincipal !== principalText) {
        invalidateActors();
    }

    // Create the agent once, and make concurrent callers wait until its root key is ready.
    if (!administratorAgentReady) {
        const identity = getIdentity();
        administratorAgentPrincipal = principalText;
        administratorAgentReady = createAgent(identity).then(agent => {
            administratorAgentInstance = agent;
            return agent;
        }).catch(err => {
            administratorAgentReady = null;
            administratorAgentPrincipal = null;
            throw err;
        });
    }
    if (!administratorAgentInstance) {
        await administratorAgentReady;
    }

    // Create actor for the administrator canister
    if (!administratorActor) {
        administratorActor = Actor.createActor(administratorIdlFactory, {
            agent: administratorAgentInstance,
            canisterId: CANISTER_IDS.ADMINISTRATOR
        });
    }

    return administratorActor;
}

/**
 * Query portal exits from a user node without joining.
 * @param {string} canisterId Destination node id.
 * @returns {Promise<Array>} Portal records, or an empty list when unreadable.
 * Side effect: Query call to user_node.getPortals.
 */
export async function queryUserNodePortals(canisterId) {
    if (!isCanisterId(canisterId)) return null;
    try {
        const actor = await createUserNodeActor(canisterId);
        if (!actor?.getPortals) return null;
        return await actor.getPortals();
    } catch (error) {
        log.warn('Could not query node portals', error);
        return null;
    }
}

/**
 * Query user node lifecycle.
 * @param {boolean} canisterId
 * @returns {Promise<*|null>}
 * Side effect: Calls a canister actor.
 */
export async function queryUserNodeLifecycle(canisterId) {
    if (!isCanisterId(canisterId)) return null;
    try {
        const actor = await createUserNodeActor(canisterId);
        if (!actor?.getWorldLifecycle) return null;
        const { lifecycleFromCanister } = await import('../world/worldLifecycle.js');
        return lifecycleFromCanister(await actor.getWorldLifecycle());
    } catch (error) {
        log.warn('Could not query node lifecycle', error);
        return null;
    }
}

async function createUserNodeActor(canisterId) {
    await authState.ready;
    const identity = getIdentity();
    const agent = await createAgent(identity);
    return Actor.createActor(userNodeIdlFactory, {
        agent,
        canisterId,
    });
}

// Get user node actor for the currently connected node.
/**
 * Return a cached user_node actor for the current node and identity.
 * @returns {Promise<object|null>}
 * Side effect: Creates an HttpAgent when the node or identity changed.
 */
export async function getUserNodeActor() {
    // TreeHouse is a local label, not a canister id. New users also have no node yet.
    if (!isCanisterId(nodeSettings.nodeId)) {
        log.warn('No user node ID available yet - returning null (normal for TreeHouse or new users)');
        return null;
    }

    await authState.ready;

    const principalText = currentPrincipalText();
    if (
        userNodeAgentReady &&
        (userNodeAgentPrincipal !== principalText || userNodeActorCanisterId !== nodeSettings.nodeId)
    ) {
        userNodeAgentInstance = null;
        userNodeActor = null;
        userNodeAgentPrincipal = null;
        userNodeActorCanisterId = null;
        userNodeAgentReady = null;
    }

    if (!userNodeAgentReady) {
        const identity = getIdentity();
        const nodeId = nodeSettings.nodeId;
        userNodeAgentPrincipal = principalText;
        userNodeActorCanisterId = nodeId;
        userNodeAgentReady = createAgent(identity).then(agent => {
            userNodeAgentInstance = agent;
            return agent;
        }).catch(err => {
            userNodeAgentReady = null;
            userNodeAgentPrincipal = null;
            userNodeActorCanisterId = null;
            throw err;
        });
    }
    await userNodeAgentReady;

    if (!userNodeActor || userNodeActorCanisterId !== nodeSettings.nodeId) {
        userNodeActor = Actor.createActor(userNodeIdlFactory, {
            agent: userNodeAgentInstance,
            canisterId: nodeSettings.nodeId
        });
        userNodeActorCanisterId = nodeSettings.nodeId;
    }

    return userNodeActor;
}

/**
 * Actor for the signed-in user's own node, even while TreeHouse or another
 * node is the active world. Returns null when this account has no node yet.
 */
export async function getOwnUserNodeActor() {
    if (!nodeSettings.userOwnedNodes?.length) {
        try {
            await getAccessibleCanisters();
        } catch (error) {
            log.warn('Could not look up the user node canister', error);
        }
    }

    const ownId = nodeSettings.userOwnedNodes && nodeSettings.userOwnedNodes[0];
    if (!isCanisterId(ownId)) return null;
    const owned = (nodeSettings.availableNodes || []).some((node) => (
        node.canisterId === ownId && node.owner === user.getUserPrincipal()
    ));
    if (nodeSettings.availableNodes?.length && !owned) return null;

    if (nodeSettings.nodeId === ownId) {
        return getUserNodeActor();
    }

    const principalText = currentPrincipalText();
    if (ownNodeActor && ownNodeActorId === ownId && ownNodeActorPrincipal === principalText) {
        return ownNodeActor;
    }

    ownNodeActor = await createUserNodeActor(ownId);
    ownNodeActorId = ownId;
    ownNodeActorPrincipal = principalText;
    return ownNodeActor;
}

function mapCanisterDetails(details) {
    return {
        canisterId: details.canisterId.toText ? details.canisterId.toText() : String(details.canisterId || ''),
        owner: details.owner.toText ? details.owner.toText() : String(details.owner || ''),
        isPublic: Boolean(details.isPublic),
        username: details.username,
        cycles: optionalNat(details.cycles),
        title: optionalText(details.title),
        autoUpgrade: Boolean(details.autoUpgrade),
    };
}

async function overlayOwnNodeCycles(nodes) {
    const principal = user.getUserPrincipal();
    const owned = ownedCanisterIds(nodes, principal);
    if (!owned.length) return nodes;
    try {
        const actor = await getAdministratorActor();
        if (typeof actor.getOwnNodeCycles !== 'function') return nodes;
        const cycles = optionalNat(await withTimeout(
            actor.getOwnNodeCycles(),
            ADMINISTRATOR_CALL_TIMEOUT_MS,
            ADMINISTRATOR_UNREACHABLE,
        ));
        return applyOwnNodeCycles(nodes, principal, cycles);
    } catch (error) {
        log.warn('Could not read own node cycles', error);
        return applyOwnNodeCycles(nodes, principal, null);
    }
}

/**
 * Fetch one directory page of accessible nodes.
 * @param {number} offset Page offset.
 * @param {number} limit Page size, default 20.
 * @returns {Promise<object>} Normalized directory page.
 * Side effect: Query calls to the active directory.
 */
export async function fetchAccessibleCanistersPage(offset = 0, limit = DIRECTORY_PAGE_SIZE) {
    const actor = await getAdministratorActor();
    const raw = await withTimeout(
        actor.getAccessibleCanistersWithDetails(offset, limit),
        ADMINISTRATOR_CALL_TIMEOUT_MS,
        ADMINISTRATOR_UNREACHABLE,
    );
    const page = normalizeDirectoryPage(raw, { offset, limit });
    const items = await overlayOwnNodeCycles(page.items.map(mapCanisterDetails));
    return { ...page, items };
}

// Get List of all Canisters with Access
export async function getAccessibleCanisters() {
    try {
        const accessibleList = await accessibleCanistersCache.load(async () => {
            const active = getActiveDirectory();
            if (active?.builtIn || isBuiltinDirectoryActive()) {
                const actor = await getAdministratorActor();
                try {
                    const info = await fetchDirectoryInfo(actor, 'Otherland');
                    if (info?.name) {
                        const { setActiveRegistryName } = await import('./directory/registryDisplay.js');
                        setActiveRegistryName(info.name);
                    }
                } catch {
                    // Administrator listing still works if metadata is unavailable.
                }
                const rows = await fetchAllDirectoryPages((offset, limit) => (
                    withTimeout(
                        actor.getAccessibleCanistersWithDetails(offset, limit),
                        ADMINISTRATOR_CALL_TIMEOUT_MS,
                        ADMINISTRATOR_UNREACHABLE,
                    )
                ));
                return overlayOwnNodeCycles(rows.map(mapCanisterDetails));
            }

            const canisterId = activeDirectoryCanisterId();
            const actor = await createOpenDirectoryActor(canisterId);
            const info = await fetchDirectoryInfo(actor, active?.label || active?.name || '');
            updateCustomDirectory(canisterId, {
                name: info.name || active?.name,
                description: info.description || active?.description,
                capabilities: info.capabilities,
                standard: info.standard !== false,
            });
            return listDirectoryNodes(actor);
        });

        nodeSettings.userOwnedNodes = ownedCanisterIds(accessibleList, user.getUserPrincipal());

        clearNetworkStatus();
        return accessibleList;
    } catch (error) {
        reportAdministratorUnavailable(error);
        return [];
    }
}

// Refresh Node List
export async function refreshNodeList() {
    invalidateAccessibleCanistersCache();

    // Get updated list of accessible canisters and update nodeSettings
    nodeSettings.availableNodes = await getAccessibleCanisters()
    log.info(nodeSettings.availableNodes);

    const nodes = nodeSettings.availableNodes;
    const { rememberNodeLifecycle } = await import('../world/worldRuntime.js');
    await Promise.all((nodes || []).map(async (node) => {
        const lifecycle = await queryUserNodeLifecycle(node.canisterId);
        if (lifecycle) rememberNodeLifecycle(node.canisterId, lifecycle);
    }));
    const { renderWorldLists } = await import('../ui/worldLists.js');
    renderWorldLists();
    return;
}

/**
 * Refresh node directory statuses.
 * @returns {Promise<*>}
 * Side effect: Touches the DOM.
 */
export async function refreshNodeDirectoryStatuses() {
    const table = document.querySelector('#node-table');
    if (!table) return;
    const { knownNodeLifecycle, currentLifecycle } = await import('../world/worldRuntime.js');
    for (const row of table.querySelectorAll('tr[data-canister-id]')) {
        const canisterId = row.dataset.canisterId;
        const node = (nodeSettings.availableNodes || []).find((item) => item.canisterId === canisterId);
        if (!node) continue;
        const known = knownNodeLifecycle(canisterId);
        const phase = canisterId === nodeSettings.nodeId ? currentLifecycle().phase : (known?.phase || 'live');
        const view = nodeDirectoryRow(node, { phase, reachable: true });
        const badge = row.querySelector('.world-status-badge');
        if (!badge) continue;
        badge.className = `world-status-badge is-${view.statusKey}`;
        badge.textContent = view.status;
    }
}

// Send a locally chosen username once this canister id is the connected node.
async function syncUsernameForNode(canisterId) {
    if (!isCanisterId(canisterId)) return;
    const previousId = nodeSettings.nodeId;
    const switched = previousId !== canisterId;
    if (switched) nodeSettings.nodeId = canisterId;
    try {
        const actor = await getUserNodeActor();
        await syncPendingUsername({
            actor,
            storage: localStorage,
            notify: (message) => showNoticeDialog({ title: 'Username', message: 'Error: ' + message }),
        });
    } catch (error) {
        log.error('Failed to sync username:', error);
        const message = error && error.message ? error.message : String(error);
        await showNoticeDialog({ title: 'Username', message: 'Error: ' + message });
    } finally {
        if (switched && previousId) nodeSettings.nodeId = previousId;
    }
}

// Request new canister creation by Administrator
function showNodeRequestError(message) {
    const el = document.getElementById('node-request-error');
    if (el) el.textContent = message || '';
}

/**
 * Ask Administrator to create or return the caller's user node.
 * @returns {Promise<string|null>} Canister id text, or null on failure.
 * Side effect: Calls administrator.requestCanister and refreshes the node list.
 */
export async function requestNewCanister() {
    try {
        const active = getActiveDirectory();
        if (!active?.builtIn && !active?.capabilities?.provisioning) {
            const { guardAdministratorFeature } = await import('../ui/directorySettings.js');
            await guardAdministratorFeature('Creating a node');
            return;
        }
        // Get Administrator Actor
        const actor = await getAdministratorActor();
        
        // Call the administrator canister’s requestCanister function
        const result = await actor.requestCanister();
        
        // Assuming the response contains the canister ID
        if ('ok' in result) {
            const userCanisterId = result.ok; // Result.ok is the Principal
            const createdId = userCanisterId.toText();
            localStorage.setItem('userCanisterId', createdId);
            log.info(`User Canister ID: ${userCanisterId}`);
            showNodeRequestError('');
            await syncUsernameForNode(createdId);
            invalidateAccessibleCanistersCache();
            await getAccessibleCanisters();
            return userCanisterId;
        } else {
            throw new Error(result.err);
        }
    } catch (error) {
        log.error('Error requesting canister:', error);
        const message = error && error.message ? error.message : String(error);
        showNodeRequestError(message);
    }
}

// Get own canister ID from cache or Administrator
export async function getUserCanisterId() {
    const canisterId = nodeSettings.userOwnedNodes[0] || null;
    if (!canisterId) {
        log.error('No canister assigned. Please request a canister first.');
        return null;
    } else {
        return canisterId;
    };
}

// Join Node
/**
 * Call user_node.joinSession and unwrap the typed Result.
 * @returns {Promise<*>} Joined principal.
 * Side effect: Calls the current user node. Throws a typed error on failure.
 */
export async function joinNetworkSession() {
    const actor = await getUserNodeActor();
    if (!actor) {
        throw new Error('No user node is connected');
    }
    const principal = unwrapNodeResult(await actor.joinSession());
    log.info(`Joined Network session with principal: ${principal}`);
    return principal;
}

// Leave Node
/**
 * Call user_node.leaveSession when a node actor is available.
 * @returns {Promise<void>}
 * Side effect: Calls the current user node.
 */
export async function leaveNetworkSession() {
    const actor = await getUserNodeActor();
    if (!actor) return;
    await actor.leaveSession();
    log.info("Left Network session");
}

nodeSettings.changeNode = async function changeNode(newNode) {
    const previousType = this.nodeType;
    const previousId = this.nodeId;
    if ((previousType === 2 || previousType === 3) && (newNode.type !== previousType || newNode.id !== previousId)) {
        const { leaveNetworkSession: leaveSession } = await import('../network/networkSession.js');
        await leaveSession();
    }
    this.nodeType = newNode.type;
    this.nodeId = newNode.id;
    this.worldConnected = true;
    this.nodeOwnerPrincipal = newNode.owner || this.nodeOwnerPrincipal || null;
    const listed = (this.availableNodes || []).find((node) => node.canisterId === newNode.id);
    if (listed) {
        this.nodeOwner = listed.username || listed.owner || this.nodeOwner;
        this.nodeTitle = listed.title || this.nodeTitle || '';
    } else if (newNode.title) {
        this.nodeTitle = newNode.title;
    }

    this.displayNodeConfig();

    const editNodeBtn = document.getElementById("edit-node-btn");
    const nodeSettingsBtn = document.getElementById("node-settings-btn");
    const enterFriendsBtn = document.getElementById("enter-friends-treehouse");
    if (editNodeBtn) editNodeBtn.style.display = "none";
    if (nodeSettingsBtn) nodeSettingsBtn.style.display = "none";
    if (enterFriendsBtn) enterFriendsBtn.style.display = "none";

    switch (this.nodeType) {
    case 0: // My TreeHouse
        await refreshKhetTable();
        break;
    case 1: // Friend's TreeHouse
        this.nodeOwner = null;
        this.displayNodeConfig();
        if (enterFriendsBtn) enterFriendsBtn.style.display = "block";
        break;
    case 2: // Own Otherland Node
        await syncUsernameForNode(this.nodeId);
        await refreshKhetTable();
        {
            const { refreshNodeRole } = await import('../network/networkSession.js');
            await refreshNodeRole();
        }
        if (editNodeBtn) editNodeBtn.style.display = "block";
        if (nodeSettingsBtn) nodeSettingsBtn.style.display = "block";
        break;
    case 3: // Otherland Node
        {
            const { refreshNodeRole } = await import('../network/networkSession.js');
            await refreshNodeRole();
            if (this.canBuild && editNodeBtn) {
                editNodeBtn.style.display = "block";
            }
            if (this.canManageWorld && nodeSettingsBtn) {
                nodeSettingsBtn.style.display = "block";
            }
        }
        break;
    case 4:
        break;
    default:
        break;
    }
};

nodeSettings.exportNodeConfig = async function exportNodeConfig() {
    const { khetController } = await import('../khet/controller.js');
    const { online } = await import('../network/peermesh.js');

    let totalSize = 0;
    for (const khet of Object.values(khetController.khets)) {
        if (khet?.gltfData?.byteLength) {
            totalSize += khet.gltfData.byteLength;
        } else if (typeof khet?.gltfDataSize === 'number') {
            totalSize += khet.gltfDataSize;
        }
    }

    const { loadWorldAvatarConfig } = await import('../avatars/persist.js');
    const { policyToPeerConfig } = await import('../avatars/policy.js');
    const avatarConfig = await loadWorldAvatarConfig({ nodeType: this.nodeType });
    const peerPolicy = policyToPeerConfig(avatarConfig.policy);
    this.avatarMode = peerPolicy.avatarMode;
    this.allowViewerOnly = peerPolicy.allowViewerOnly;
    this.freeAvatarChoice = peerPolicy.freeAvatarChoice;
    this.standardAvatars = avatarConfig.standardAvatars;

    return {
        type: 1,
        owner: online.ownID,
        ownerPrincipal: user.getUserPrincipal() || '',
        ownerUsername: user.getUserName() || '',
        totalSize: totalSize,
        peerNetworkAllowed: this.peerNetworkAllowed,
        freeAvatarChoice: this.freeAvatarChoice,
        standardAccessMode: this.standardAccessMode,
        avatarMode: this.avatarMode,
        allowViewerOnly: this.allowViewerOnly,
        standardAvatars: this.standardAvatars,
    };
};