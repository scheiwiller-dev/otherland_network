import { Actor, HttpAgent } from '@icp-sdk/core/agent';
import { idlFactory as cardinalIdlFactory } from './bindings/cardinal/cardinal.did.js';
import { idlFactory as userNodeIdlFactory } from './bindings/user_node/user_node.did.js';
import { isCanisterId } from './canisterId.js';
import { user, authState, getIdentity } from './runtime/userState.js';
import { nodeSettings } from './runtime/nodeState.js';
import { syncPendingUsername } from './usernameSync.js';
import { CANISTER_IDS } from './canisterIds.js';
import { CARDINAL_CALL_TIMEOUT_MS, CARDINAL_UNREACHABLE, httpAgentOptions, withTimeout } from './network.js';
import { clearNetworkStatus, reportCardinalUnavailable } from './networkStatus.js';
import { nodeHeading, ownerLine } from './nodeListLabel.js';
import { ownedCanisterIds } from './ownedNodes.js';
import { nodeDirectoryRow } from './nodeDirectory.js';
import { showNoticeDialog } from './ui/dialogs.js';
import { createLogger } from './utils/logger.js';
import { CANISTER_CACHE_TTL_MS, createTtlCache } from './cycleGuards.js';

const log = createLogger('nodeManager');
const accessibleCanistersCache = createTtlCache(CANISTER_CACHE_TTL_MS);

export function invalidateAccessibleCanistersCache() {
    accessibleCanistersCache.invalidate();
}

export { nodeSettings };

async function refreshKhetTable() {
    const { updateKhetTable } = await import('./khet/uiTable.js');
    await updateKhetTable();
}

let cardinalAgentInstance = null;
let cardinalActor = null;
let cardinalAgentPrincipal = null;
let cardinalAgentReady = null;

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
    cardinalAgentInstance = null;
    cardinalActor = null;
    cardinalAgentPrincipal = null;
    cardinalAgentReady = null;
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
        ? await withTimeout(HttpAgent.create(options), CARDINAL_CALL_TIMEOUT_MS, CARDINAL_UNREACHABLE)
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

// Initialize cardinal agent actor with user identity
export async function getCardinalActor() {
    await authState.ready;

    if (!CANISTER_IDS.CARDINAL) {
        throw new Error(CARDINAL_UNREACHABLE);
    }

    const principalText = currentPrincipalText();
    if (cardinalAgentInstance && cardinalAgentPrincipal !== principalText) {
        invalidateActors();
    }

    // Create the agent once, and make concurrent callers wait until its root key is ready.
    if (!cardinalAgentReady) {
        const identity = getIdentity();
        cardinalAgentPrincipal = principalText;
        cardinalAgentReady = createAgent(identity).then(agent => {
            cardinalAgentInstance = agent;
            return agent;
        }).catch(err => {
            cardinalAgentReady = null;
            cardinalAgentPrincipal = null;
            throw err;
        });
    }
    if (!cardinalAgentInstance) {
        await cardinalAgentReady;
    }

    // Create actor for the cardinal canister
    if (!cardinalActor) {
        cardinalActor = Actor.createActor(cardinalIdlFactory, {
            agent: cardinalAgentInstance,
            canisterId: CANISTER_IDS.CARDINAL
        });
    }

    return cardinalActor;
}

export async function queryUserNodeLifecycle(canisterId) {
    if (!isCanisterId(canisterId)) return null;
    try {
        const actor = await createUserNodeActor(canisterId);
        if (!actor?.getWorldLifecycle) return null;
        const { lifecycleFromCanister } = await import('./worldLifecycle.js');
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

// Get List of all Canisters with Access
export async function getAccessibleCanisters() {
    try {
        const accessibleList = await accessibleCanistersCache.load(async () => {
            const actor = await getCardinalActor();
            const accessibleCanisters = await withTimeout(
                actor.getAccessibleCanistersWithDetails(),
                CARDINAL_CALL_TIMEOUT_MS,
                CARDINAL_UNREACHABLE,
            );
            return accessibleCanisters.map(details => ({
                canisterId: details.canisterId.toText(),
                owner: details.owner.toText(),
                isPublic: details.isPublic,
                username: details.username,
                cycles: details.cycles,
                title: Array.isArray(details.title) && details.title.length ? String(details.title[0]) : '',
            }));
        });

        nodeSettings.userOwnedNodes = ownedCanisterIds(accessibleList, user.getUserPrincipal());

        clearNetworkStatus();
        return accessibleList;
    } catch (error) {
        reportCardinalUnavailable(error);
        return [];
    }
}

// Refresh Node List
export async function refreshNodeList() {
    invalidateAccessibleCanistersCache();

    // Get updated list of accessible canisters and update nodeSettings
    nodeSettings.availableNodes = await getAccessibleCanisters()
    log.info(nodeSettings.availableNodes);

    // Select the table
    const table = document.querySelector('#node-table');

    // Clear existing data rows (keep the header row)
    const rows = table.querySelectorAll('tr');
    for (let i = 1; i < rows.length; i++) {
        rows[i].remove();
    }

    // Get the user's principal
    const userPrincipal = user.getUserPrincipal();

    // Populate the table with Node data
    const nodes = nodeSettings.availableNodes;
    const { knownNodeLifecycle, currentLifecycle, rememberNodeLifecycle } = await import('./worldRuntime.js');
    await Promise.all((nodes || []).map(async (node) => {
        const lifecycle = await queryUserNodeLifecycle(node.canisterId);
        if (lifecycle) rememberNodeLifecycle(node.canisterId, lifecycle);
    }));
    if (nodes.length > 0) {
        document.getElementById("node-table").style.display = "block";
        for (const node of nodes) {
            const tr = document.createElement('tr');
            tr.dataset.canisterId = node.canisterId;

            // Highlight the row if the owner is the current user
            const owned = node.owner === userPrincipal
                || (nodeSettings.userOwnedNodes || []).includes(node.canisterId);
            if (owned) {
                tr.style.color = "#00d4ff";
            }

            const tdId = document.createElement('td');
            const heading = nodeHeading(node);
            tdId.textContent = heading;
            if (heading === node.canisterId) tdId.className = 'principal-id';
            tr.appendChild(tdId);

            const tdOwner = document.createElement('td');
            tdOwner.textContent = ownerLine(node);
            tr.appendChild(tdOwner);

            const known = knownNodeLifecycle(node.canisterId);
            const currentPhase = node.canisterId === nodeSettings.nodeId
                ? currentLifecycle().phase
                : known?.phase;
            const row = nodeDirectoryRow(node, {
                phase: currentPhase || known?.phase || 'live',
                reachable: node.cycles !== null,
            });

            // Cycles column
            const tdCycles = document.createElement('td');
            tdCycles.textContent = row.cycles;
            tr.appendChild(tdCycles);

            const tdStatus = document.createElement('td');
            const status = document.createElement('span');
            status.className = `world-status-badge is-${row.statusKey}`;
            status.textContent = row.status;
            tdStatus.appendChild(status);
            tr.appendChild(tdStatus);

            // Connect column
            const tdConnect = document.createElement('td');
            const connectNodeBtn = document.createElement('button');
            connectNodeBtn.textContent = "Connect";
            connectNodeBtn.addEventListener('click', async () => {
                document.getElementById("enter-node-btn").style.display = "block";
                const ownedNow = node.owner === userPrincipal
                    || (nodeSettings.userOwnedNodes || []).includes(node.canisterId);
                await nodeSettings.changeNode({
                    type: ownedNow ? 2 : 3,
                    id: node.canisterId,
                    owner: node.owner,
                    title: node.title,
                });
                const { refreshWorldLifecycleButtons } = await import('./ui/worldLifecycleUi.js');
                refreshWorldLifecycleButtons();
            });
            tdConnect.appendChild(connectNodeBtn);
            tr.appendChild(tdConnect);

            // Append the row to the table
            table.appendChild(tr);
        }
    } else {
        document.getElementById("node-table").style.display = "none";
    }
    document.getElementById("node-list").style.display = "block";
    return;
}

export async function refreshNodeDirectoryStatuses() {
    const table = document.querySelector('#node-table');
    if (!table) return;
    const { knownNodeLifecycle, currentLifecycle } = await import('./worldRuntime.js');
    for (const row of table.querySelectorAll('tr[data-canister-id]')) {
        const canisterId = row.dataset.canisterId;
        const node = (nodeSettings.availableNodes || []).find((item) => item.canisterId === canisterId);
        if (!node) continue;
        const known = knownNodeLifecycle(canisterId);
        const phase = canisterId === nodeSettings.nodeId ? currentLifecycle().phase : (known?.phase || 'live');
        const view = nodeDirectoryRow(node, { phase, reachable: node.cycles !== null });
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

// Request new canister creation by Cardinal
function showNodeRequestError(message) {
    const el = document.getElementById('node-request-error');
    if (el) el.textContent = message || '';
}

export async function requestNewCanister() {
    try {
        // Get Cardinal Actor
        const actor = await getCardinalActor();
        
        // Call the cardinal canister’s requestCanister function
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

// Get own canister ID from cache or Cardinal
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
export async function joinNetworkSession() {
    const actor = await getUserNodeActor();
    if (!actor) {
        throw new Error('No user node is connected');
    }
    const principal = await actor.joinSession();
    log.info(`Joined Network session with principal: ${principal}`);
    return principal;
}

// Leave Node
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
        const { leaveNetworkSession: leaveSession } = await import('./networkSession.js');
        await leaveSession();
    }
    this.nodeType = newNode.type;
    this.nodeId = newNode.id;
    this.nodeOwnerPrincipal = newNode.owner || this.nodeOwnerPrincipal || null;
    const listed = (this.availableNodes || []).find((node) => node.canisterId === newNode.id);
    if (listed) {
        this.nodeOwner = listed.username || listed.owner || this.nodeOwner;
        this.nodeTitle = listed.title || this.nodeTitle || '';
    } else if (newNode.title) {
        this.nodeTitle = newNode.title;
    }

    this.displayNodeConfig();

    document.getElementById("edit-node-btn").style.display = "none";
    document.getElementById("node-settings-btn").style.display = "none";
    document.getElementById("enter-friends-treehouse").style.display = "none";

    switch (this.nodeType) {
    case 0: // My TreeHouse
        await refreshKhetTable();
        break;
    case 1: // Friend's TreeHouse
        this.nodeOwner = null;
        this.displayNodeConfig();
        document.getElementById("enter-friends-treehouse").style.display = "block";
        break;
    case 2: // Own Otherland Node
        await syncUsernameForNode(this.nodeId);
        await refreshKhetTable();
        {
            const { refreshNodeRole } = await import('./networkSession.js');
            await refreshNodeRole();
        }
        document.getElementById("edit-node-btn").style.display = "block";
        document.getElementById("node-settings-btn").style.display = "block";
        break;
    case 3: // Otherland Node
        {
            const { refreshNodeRole } = await import('./networkSession.js');
            await refreshNodeRole();
            if (this.canBuild) {
                document.getElementById("edit-node-btn").style.display = "block";
            }
            if (this.canManageWorld) {
                document.getElementById("node-settings-btn").style.display = "block";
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
    const { khetController } = await import('./khet/controller.js');
    const { online } = await import('./peermesh.js');

    let totalSize = 0;
    for (const khet of Object.values(khetController.khets)) {
        if (khet?.gltfData?.byteLength) {
            totalSize += khet.gltfData.byteLength;
        } else if (typeof khet?.gltfDataSize === 'number') {
            totalSize += khet.gltfDataSize;
        }
    }

    const { loadWorldAvatarConfig } = await import('./avatars/persist.js');
    const { policyToPeerConfig } = await import('./avatars/policy.js');
    const avatarConfig = await loadWorldAvatarConfig({ nodeType: this.nodeType });
    const peerPolicy = policyToPeerConfig(avatarConfig.policy);
    this.avatarMode = peerPolicy.avatarMode;
    this.allowViewerOnly = peerPolicy.allowViewerOnly;
    this.freeAvatarChoice = peerPolicy.freeAvatarChoice;
    this.standardAvatars = avatarConfig.standardAvatars;

    return {
        type: 1,
        owner: online.ownID,
        totalSize: totalSize,
        peerNetworkAllowed: this.peerNetworkAllowed,
        freeAvatarChoice: this.freeAvatarChoice,
        standardAccessMode: this.standardAccessMode,
        avatarMode: this.avatarMode,
        allowViewerOnly: this.allowViewerOnly,
        standardAvatars: this.standardAvatars,
    };
};