/** Friends list, invitations, and friend-node visit actions for the signed-in user. */
import { Principal } from '@icp-sdk/core/principal';
import { getAccessibleCanisters, getAdministratorActor, nodeSettings } from '../nodes/nodeManager.js';
import { ADMINISTRATOR_CALL_TIMEOUT_MS, ADMINISTRATOR_UNREACHABLE, withTimeout } from '../network/network.js';
import { reportAdministratorUnavailable } from '../network/networkStatus.js';
import { lookupPersonLabel, renderPerson } from '../identity/principalLabel.js';
import { showCheckboxDialog, showConfirmDialog, showNoticeDialog } from '../ui/dialogs.js';
import { user } from '../runtime/userState.js';
import {
    inviteNodePlan,
    listOwnedNodes,
    visitNodeState,
} from './friendNodes.js';
import { accessDiff, nodeAccessState } from './friendAccess.js';
import { friendWorldLabel } from './friendWorld.js';
import { applyListFilter, getListFilter } from '../ui/lists/listFilters.js';
import { paginateList } from '../ui/lists/listPagination.js';
import { refreshFilterButtons, showListFilterDialog } from '../ui/listFilterDialog.js';
import { inviteCopyText } from '../treehouse/inviteLinks.js';
import { formatInviteExpiry, invitationRecord, invitationToken, invitePath } from '../treehouse/inviteLinks.js';
import { refreshBlockedUsers } from './personalBlocks.js';
import {
    fetchFriendPresence,
    presenceBadgeLabel,
    presenceFor,
} from './friendsPresence.js';
import { openDirectMessage } from './chat.js';
import { createLogger } from '../utils/logger.js';
import { actionFailureMessage, inviteAcceptMessage, sortFriendsHudEntries } from './friendsHud.js';

export { inviteAcceptMessage, sortFriendsHudEntries };

const log = createLogger('friends');
let friendsListInflight = null;
let friendsPage = 1;
let friendsFilterBound = false;

function setPendingBadge(count) {
    const badge = document.getElementById('profile-pending-badge');
    const button = document.getElementById('profile-btn');
    if (badge) {
        if (count > 0) {
            badge.textContent = count > 99 ? '99+' : String(count);
            badge.classList.remove('hidden');
        } else {
            badge.textContent = '';
            badge.classList.add('hidden');
        }
    }
    if (button) button.classList.toggle('has-pending-requests', count > 0);
}

function markUnavailable(button) {
    button.classList.add('is-unavailable');
    button.setAttribute('aria-disabled', 'true');
}

function canisterError(result) {
    if (result && typeof result === 'object' && 'err' in result) return String(result.err);
    return null;
}

async function visitFriendTreehouse(friendPrincipal, friendLabel, host) {
    if (!host?.peerId || host.open === false) {
        await showNoticeDialog({
            title: 'Visit TreeHouse',
            message: `${friendLabel}'s TreeHouse is not open right now.`,
        });
        return;
    }
    const { connectRemoteTreehouseWorld } = await import('../world/worldConnectionRuntime.js');
    await connectRemoteTreehouseWorld(host.peerId, { label: `${friendLabel}'s TreeHouse` });
    const { enterWorld } = await import('../ui/treehouseControls.js');
    await enterWorld();
    log.info('Visiting TreeHouse for', friendLabel, host.peerId);
}

async function visitFriendNode(friendPrincipal, friendLabel) {
    const nodes = nodeSettings.availableNodes && nodeSettings.availableNodes.length
        ? nodeSettings.availableNodes
        : await getAccessibleCanisters();
    const state = visitNodeState(nodes, friendPrincipal.toText());
    if (!state.available) {
        const request = await showConfirmDialog({
            title: 'Visit node',
            message: `${state.reason} Request access from ${friendLabel}?`,
            confirmLabel: 'Request access',
            cancelLabel: 'Close',
        });
        if (!request) return;
        const actor = await getAdministratorActor();
        const result = await actor.requestNodeAccess(friendPrincipal.toText());
        const message = canisterError(result);
        await showNoticeDialog({
            title: 'Visit node',
            message: message ? 'Error: ' + message : `Access request sent to ${friendLabel}.`,
        });
        return;
    }
    const own = state.node.owner === user.getUserPrincipal();
    await nodeSettings.changeNode({ type: own ? 2 : 3, id: state.node.canisterId });
    const { enterWorld } = await import('../ui/treehouseControls.js');
    await enterWorld();
    log.info('Visiting node for', friendLabel, state.node.canisterId);
}

async function allowedUsersForNode(actor, node) {
    const owner = node?.owner || user.getUserPrincipal();
    if (typeof actor.getAllowedUsersFor === 'function' && owner) {
        try {
            return await actor.getAllowedUsersFor(Principal.fromText(owner));
        } catch {
            // Fall back to the caller's allow-list.
        }
    }
    if (typeof actor.getAllowedUsers === 'function') {
        return actor.getAllowedUsers();
    }
    return [];
}

async function inviteFriendToNode(friendPrincipal, friendLabel) {
    let nodes = nodeSettings.availableNodes;
    if (!nodes) nodes = await getAccessibleCanisters();
    const owned = listOwnedNodes(nodes, user.getUserPrincipal());
    const plan = inviteNodePlan(owned);

    if (plan.kind === 'none') {
        await showNoticeDialog({
            title: 'Invite to my node',
            message: plan.reason,
        });
        return;
    }

    const actor = await getAdministratorActor();
    const choices = [];
    const previouslyInvited = [];
    for (const node of plan.nodes) {
        const allowed = await allowedUsersForNode(actor, node);
        const state = nodeAccessState(node, friendPrincipal, allowed);
        if (state.invited) previouslyInvited.push(node.canisterId);
        choices.push({
            id: node.canisterId,
            label: state.title,
            hint: [state.label, node.canisterId !== state.title ? node.canisterId : ''].filter(Boolean).join(' · '),
            checked: state.hasAccess,
            disabled: state.isPublic,
        });
    }

    const selected = await showCheckboxDialog({
        title: 'Invite to my node',
        message: `Choose which nodes ${friendLabel} may visit. Uncheck a node to revoke access.`,
        choices,
        confirmLabel: 'Save',
        cancelLabel: 'Cancel',
    });
    if (!selected) return;

    const nextInvited = selected.filter((id) => {
        const node = plan.nodes.find((entry) => entry.canisterId === id);
        return node && !node.isPublic;
    });
    const diff = accessDiff(previouslyInvited, nextInvited);
    const errors = [];
    for (const canisterId of diff.grant) {
        try {
            const result = await actor.addAllowedUser(Principal.fromText(canisterId), friendPrincipal);
            const message = canisterError(result);
            if (message) errors.push(message);
        } catch (error) {
            errors.push(actionFailureMessage(error, 'Could not grant node access'));
        }
    }
    for (const canisterId of diff.revoke) {
        const node = plan.nodes.find((entry) => entry.canisterId === canisterId);
        if (node?.isPublic) continue;
        try {
            const result = typeof actor.removeAllowedUser === 'function'
                ? await actor.removeAllowedUser(Principal.fromText(canisterId), friendPrincipal)
                : await actor.removeAllowed(friendPrincipal);
            const message = canisterError(result);
            if (message) errors.push(message);
        } catch (error) {
            errors.push(actionFailureMessage(error, 'Could not revoke node access'));
        }
    }
    if (errors.length) {
        await showNoticeDialog({ title: 'Invite to my node', message: 'Error: ' + errors[0] });
        await updateFriendsList();
        return;
    }
    const granted = diff.grant.length;
    const revoked = diff.revoke.length;
    const summary = granted || revoked
        ? `${friendLabel} access updated${granted ? ` · invited to ${granted}` : ''}${revoked ? ` · revoked ${revoked}` : ''}.`
        : `${friendLabel} already has the selected access.`;
    await showNoticeDialog({
        title: 'Invite to my node',
        message: summary,
    });
}

async function confirmRemoveFriend(principal, label) {
    const confirmed = await showConfirmDialog({
        title: 'Remove friend',
        message: `Remove ${label} from your friends? This removes the friendship for both of you.`,
        confirmLabel: 'Remove',
        cancelLabel: 'Cancel',
        danger: true,
    });
    if (!confirmed) return;
    const actor = await getAdministratorActor();
    await actor.removeFriend(principal);
    await updateFriendsList();
}

async function confirmBlockUser(principal, label) {
    const confirmed = await showConfirmDialog({
        title: 'Block user',
        message: `Block ${label}? They cannot send you friend requests, and their chat messages will be hidden.`,
        confirmLabel: 'Block',
        cancelLabel: 'Cancel',
        danger: true,
    });
    if (!confirmed) return;
    const actor = await getAdministratorActor();
    const result = await actor.blockPersonalUser(principal);
    const message = canisterError(result);
    if (message) {
        await showNoticeDialog({ title: 'Block user', message: 'Error: ' + message });
        return;
    }
    await refreshBlockedUsers();
    await updateFriendsList();
}

function renderFriendsHud(entries) {
    const hud = document.getElementById('friends-list-hud');
    const body = document.getElementById('friends-list-hud-body');
    if (!hud) return;
    const target = body || hud;
    target.innerHTML = '';
    const sorted = sortFriendsHudEntries(entries);
    if (!sorted.length) {
        target.textContent = 'No friends yet';
        return;
    }
    const list = document.createElement('ul');
    list.id = 'friends-list-hud-items';
    for (const entry of sorted) {
        const item = document.createElement('li');
        const badge = document.createElement('span');
        badge.className = `presence-badge is-${entry.status || 'offline'}`;
        badge.textContent = presenceBadgeLabel(entry.status);
        item.appendChild(badge);
        item.appendChild(document.createTextNode(` ${entry.label}`));
        item.title = entry.principal;
        list.appendChild(item);
    }
    target.appendChild(list);
}

// Function to update and display the friends list and pending requests
export async function updateFriendsList() {
    if (friendsListInflight) return friendsListInflight;
    friendsListInflight = (async () => {
        try {
            await loadFriendsList();
        } catch (error) {
            reportAdministratorUnavailable(error);
        } finally {
            friendsListInflight = null;
        }
    })();
    return friendsListInflight;
}

function bindFriendsFilter() {
    if (friendsFilterBound || typeof document === 'undefined') return;
    const button = document.getElementById('friends-filter-btn');
    if (!button) return;
    friendsFilterBound = true;
    button.addEventListener('click', async () => {
        const next = await showListFilterDialog('friends', { title: 'Filter Friends' });
        if (!next) return;
        friendsPage = 1;
        updateFriendsList();
    });
    refreshFilterButtons();
}

function renderFriendsPager(page) {
    const host = document.getElementById('friends-pagination');
    if (!host) return;
    host.innerHTML = '';
    if (!page.paginated) {
        host.classList.add('hidden');
        return;
    }
    host.classList.remove('hidden');
    const prev = document.createElement('button');
    prev.type = 'button';
    prev.textContent = 'Previous';
    prev.disabled = !page.hasPrevious;
    prev.addEventListener('click', () => {
        friendsPage = page.page - 1;
        updateFriendsList();
    });
    const label = document.createElement('span');
    label.className = 'list-page-label';
    label.textContent = page.label;
    const next = document.createElement('button');
    next.type = 'button';
    next.textContent = 'Next';
    next.disabled = !page.hasNext;
    next.addEventListener('click', () => {
        friendsPage = page.page + 1;
        updateFriendsList();
    });
    host.append(prev, label, next);
}

async function loadFriendsList() {
    bindFriendsFilter();
    const actor = await getAdministratorActor();
    if (!actor) {
        log.error("Not connected to Administrator canister");
        return;
    }
    try {
        const { ensureAdministratorUsername } = await import('../identity/usernameSync.js');
        const { Principal } = await import('@icp-sdk/core/principal');
        const principalText = user.getUserPrincipal();
        if (principalText) {
            await ensureAdministratorUsername({
                administrator: actor,
                principal: Principal.fromText(principalText),
                storage: typeof localStorage === 'undefined' ? null : localStorage,
                username: user.getUserName(),
            });
        }
    } catch (error) {
        log.warn('Could not ensure username registration:', error);
    }
    const friends = await withTimeout(actor.getFriends(), ADMINISTRATOR_CALL_TIMEOUT_MS, ADMINISTRATOR_UNREACHABLE);
    try {
        const { online } = await import('../network/peermesh.js');
        online.friendPrincipals = new Set((friends || []).map((principal) => principal.toText()));
    } catch (error) {
        log.warn('Could not mark friend principals for radar:', error);
    }
    const pendingRequests = await withTimeout(
        actor.getPendingFriendRequests(),
        ADMINISTRATOR_CALL_TIMEOUT_MS,
        ADMINISTRATOR_UNREACHABLE,
    );
    const outgoingRequests = typeof actor.getOutgoingFriendRequests === 'function'
        ? await withTimeout(actor.getOutgoingFriendRequests(), ADMINISTRATOR_CALL_TIMEOUT_MS, ADMINISTRATOR_UNREACHABLE)
        : [];
    const blockedUsers = typeof actor.getBlockedUsers === 'function'
        ? await withTimeout(actor.getBlockedUsers(), ADMINISTRATOR_CALL_TIMEOUT_MS, ADMINISTRATOR_UNREACHABLE)
        : [];
    await refreshBlockedUsers();
    const presenceRows = await fetchFriendPresence();
    let friendTreehouses = [];
    try {
        const { fetchFriendTreehouses } = await import('../treehouse/treehouseHostAd.js');
        friendTreehouses = await fetchFriendTreehouses();
    } catch (error) {
        log.warn('Could not load friend TreeHouses:', error);
    }
    const treehouseByFriend = new Map(friendTreehouses.map((row) => [row.friend, row]));
    const presenceByPrincipal = new Map(presenceRows.map((row) => [row.principal, row.status]));
    setPendingBadge(pendingRequests.length);

    let availableNodes = nodeSettings.availableNodes;
    try {
        availableNodes = await getAccessibleCanisters();
        nodeSettings.availableNodes = availableNodes;
    } catch (error) {
        log.warn('Could not refresh accessible nodes for friends:', error);
        availableNodes = availableNodes || [];
    }
    const ownedNodes = listOwnedNodes(availableNodes, user.getUserPrincipal());

    // Update pending requests
    const pendingRequestsDiv = document.getElementById('pending-requests');
    pendingRequestsDiv.innerHTML = '';
    if (pendingRequests.length > 0) {
        const pendingTitle = document.createElement('h3');
        pendingTitle.textContent = 'Pending Friend Requests';
        pendingRequestsDiv.appendChild(pendingTitle);

        const pendingTable = document.createElement('table');
        pendingTable.className = 'friends-table';
        const pendingHeaderRow = document.createElement('tr');

        const pendingHeaderFrom = document.createElement('th');
        pendingHeaderFrom.textContent = 'From';

        const pendingHeaderActions = document.createElement('th');
        pendingHeaderActions.textContent = 'Actions';

        pendingHeaderRow.appendChild(pendingHeaderFrom);
        pendingHeaderRow.appendChild(pendingHeaderActions);
        pendingTable.appendChild(pendingHeaderRow);

        for (const request of pendingRequests) {
            const row = document.createElement('tr');

            const cellFrom = document.createElement('td');
            renderPerson(cellFrom, await lookupPersonLabel(actor, request.from));

            const cellActions = document.createElement('td');

            const acceptBtn = document.createElement('button');
            acceptBtn.textContent = 'Accept';
            acceptBtn.style.margin = '5px';
            acceptBtn.addEventListener('click', async () => {
                const result = await actor.acceptFriendRequest(request.from);
                if ('ok' in result) {
                    await showNoticeDialog({ title: 'Friends', message: 'Friend request accepted!' });
                    await updateFriendsList();
                } else {
                    await showNoticeDialog({ title: 'Friends', message: 'Error: ' + result.err });
                }
            });

            const declineBtn = document.createElement('button');
            declineBtn.textContent = 'Decline';
            declineBtn.style.margin = '5px';
            declineBtn.addEventListener('click', async () => {
                const result = await actor.declineFriendRequest(request.from);
                if ('ok' in result) {
                    await updateFriendsList();
                } else {
                    await showNoticeDialog({ title: 'Friends', message: 'Error: ' + result.err });
                }
            });

            cellActions.appendChild(acceptBtn);
            cellActions.appendChild(declineBtn);
            row.appendChild(cellFrom);
            row.appendChild(cellActions);
            pendingTable.appendChild(row);
        }
        pendingRequestsDiv.appendChild(pendingTable);
    }

    const outgoingRequestsDiv = document.getElementById('outgoing-requests');
    if (outgoingRequestsDiv) {
        outgoingRequestsDiv.innerHTML = '';
        if (outgoingRequests.length > 0) {
            const outgoingTitle = document.createElement('h3');
            outgoingTitle.textContent = 'Outgoing Requests';
            outgoingRequestsDiv.appendChild(outgoingTitle);
            const outgoingTable = document.createElement('table');
            outgoingTable.className = 'friends-table';
            const headerRow = document.createElement('tr');
            const headerTo = document.createElement('th');
            headerTo.textContent = 'To';
            const headerActions = document.createElement('th');
            headerActions.textContent = 'Actions';
            headerRow.appendChild(headerTo);
            headerRow.appendChild(headerActions);
            outgoingTable.appendChild(headerRow);
            for (const request of outgoingRequests) {
                const row = document.createElement('tr');
                const cellTo = document.createElement('td');
                renderPerson(cellTo, await lookupPersonLabel(actor, request.to));
                const cellActions = document.createElement('td');
                const cancelBtn = document.createElement('button');
                cancelBtn.textContent = 'Cancel';
                cancelBtn.style.margin = '5px';
                cancelBtn.addEventListener('click', async () => {
                    const result = await actor.cancelFriendRequest(request.to);
                    const message = canisterError(result);
                    if (message) {
                        await showNoticeDialog({ title: 'Friends', message: 'Error: ' + message });
                        return;
                    }
                    await updateFriendsList();
                });
                cellActions.appendChild(cancelBtn);
                row.appendChild(cellTo);
                row.appendChild(cellActions);
                outgoingTable.appendChild(row);
            }
            outgoingRequestsDiv.appendChild(outgoingTable);
        }
    }

    const outgoingDiv = document.getElementById('outgoing-invites');
    if (outgoingDiv) {
        outgoingDiv.innerHTML = '';
        const outgoing = await withTimeout(
            actor.getPendingInvitations(),
            ADMINISTRATOR_CALL_TIMEOUT_MS,
            ADMINISTRATOR_UNREACHABLE,
        );
        if (outgoing.length > 0) {
            const outgoingTitle = document.createElement('h3');
            outgoingTitle.textContent = 'Invite Links';
            outgoingDiv.appendChild(outgoingTitle);
            outgoing.forEach((entry) => {
                const token = invitationToken(entry);
                const invitation = invitationRecord(entry);
                const row = document.createElement('div');
                const text = document.createElement('span');
                text.className = 'principal-id';
                const inviteUrl = typeof window !== 'undefined'
                    ? `${window.location.origin}${invitePath(token)}`
                    : invitePath(token);
                text.textContent = `${inviteUrl} · ${formatInviteExpiry(invitation.expiration)}`;
                const copyBtn = document.createElement('button');
                copyBtn.textContent = 'Copy link';
                copyBtn.style.margin = '5px';
                copyBtn.addEventListener('click', async () => {
                    try {
                        await navigator.clipboard.writeText(inviteCopyText(text.textContent, inviteUrl));
                    } catch (error) {
                        log.warn('Could not copy invite link:', error);
                    }
                });
                const cancelBtn = document.createElement('button');
                cancelBtn.textContent = 'Cancel';
                cancelBtn.style.margin = '5px';
                cancelBtn.addEventListener('click', async () => {
                    const result = await actor.cancelInvitation(token);
                    if (result && typeof result === 'object' && 'err' in result) {
                        await showNoticeDialog({ title: 'Friends', message: 'Error: ' + result.err });
                        return;
                    }
                    await updateFriendsList();
                });
                row.appendChild(text);
                row.appendChild(copyBtn);
                row.appendChild(cancelBtn);
                outgoingDiv.appendChild(row);
            });
        }
    }

    const friendsList = document.getElementById('friends-list');
    friendsList.innerHTML = ''; // Clear existing content

    // Create table for friends list
    const table = document.createElement('table');
    table.className = 'friends-table';
    const headerRow = document.createElement('tr');

    const headerPrincipal = document.createElement('th');
    headerPrincipal.textContent = 'Friend';

    const headerActions = document.createElement('th');
    headerActions.textContent = 'Actions';
    
    headerRow.appendChild(headerPrincipal);
    headerRow.appendChild(headerActions);
    table.appendChild(headerRow);

    const hudEntries = [];
    const friendRows = [];
    const accessibleNodeIds = (availableNodes || []).map((node) => node.canisterId).filter(Boolean);
    const accessibleOwners = (availableNodes || []).map((node) => node.owner).filter(Boolean);
    for (const principal of friends) {
        const label = await lookupPersonLabel(actor, principal);
        const presence = presenceRows.find((row) => row.principal === principal.toText()) || presenceFor(principal.toText());
        const status = presenceByPrincipal.get(principal.toText()) || presence.status;
        const worldLabel = friendWorldLabel(presence.world, { accessibleNodeIds, accessibleOwners });
        hudEntries.push({ label: label.primary, principal: principal.toText(), status });
        friendRows.push({
            principal,
            label,
            status,
            worldLabel,
            name: label.primary,
            owned: false,
        });
    }
    const filteredFriends = applyListFilter(friendRows, getListFilter('friends'), {
        nameOf: (entry) => entry.name,
        statusOf: (entry) => entry.status,
        ownedOf: () => false,
        searchOf: (entry) => [entry.name, entry.principal.toText(), entry.worldLabel],
    });
    const page = paginateList(filteredFriends, friendsPage);
    friendsPage = page.page;

    for (const entry of page.items) {
        const { principal, label, status, worldLabel } = entry;
        const row = document.createElement('tr');
        
        const cellPrincipal = document.createElement('td');
        renderPerson(cellPrincipal, label);
        const badge = document.createElement('span');
        badge.className = `presence-badge is-${status}`;
        badge.textContent = presenceBadgeLabel(status);
        cellPrincipal.appendChild(badge);
        if (worldLabel) {
            const world = document.createElement('div');
            world.className = 'friend-world';
            world.textContent = worldLabel;
            cellPrincipal.appendChild(world);
        }

        const cellActions = document.createElement('td');

        const dmBtn = document.createElement('button');
        dmBtn.textContent = 'DM';
        dmBtn.style.margin = '5px';
        dmBtn.addEventListener('click', () => {
            openDirectMessage({ targetId: principal.toText(), label: label.primary });
        });

        const treehouseHost = treehouseByFriend.get(principal.toText());
        const visitTreehouseBtn = document.createElement('button');
        visitTreehouseBtn.textContent = 'Visit TreeHouse';
        visitTreehouseBtn.style.margin = '5px';
        if (!treehouseHost?.peerId) markUnavailable(visitTreehouseBtn);
        visitTreehouseBtn.addEventListener('click', async () => {
            await visitFriendTreehouse(principal, label.primary, treehouseHost);
        });

        const visitBtn = document.createElement('button');
        visitBtn.textContent = 'Visit node';
        visitBtn.style.margin = '5px';
        const visitState = visitNodeState(availableNodes, principal.toText());
        if (!visitState.available) markUnavailable(visitBtn);
        visitBtn.addEventListener('click', async () => {
            await visitFriendNode(principal, label.primary);
        });

        const inviteBtn = document.createElement('button');
        inviteBtn.textContent = 'Invite to my node';
        inviteBtn.style.margin = '5px';
        if (!ownedNodes.length) markUnavailable(inviteBtn);
        inviteBtn.addEventListener('click', async () => {
            await inviteFriendToNode(principal, label.primary);
        });
        
        const removeBtn = document.createElement('button');
        removeBtn.textContent = 'Remove';
        removeBtn.style.margin = '5px';
        removeBtn.addEventListener('click', async () => {
            await confirmRemoveFriend(principal, label.primary);
        });

        const blockBtn = document.createElement('button');
        blockBtn.textContent = 'Block';
        blockBtn.style.margin = '5px';
        blockBtn.addEventListener('click', async () => {
            await confirmBlockUser(principal, label.primary);
        });

        cellActions.appendChild(dmBtn);
        cellActions.appendChild(visitTreehouseBtn);
        cellActions.appendChild(visitBtn);
        cellActions.appendChild(inviteBtn);
        cellActions.appendChild(removeBtn);
        cellActions.appendChild(blockBtn);
        row.appendChild(cellPrincipal);
        row.appendChild(cellActions);
        table.appendChild(row);
    }
    friendsList.appendChild(table);
    renderFriendsPager(page);
    renderFriendsHud(hudEntries);
    refreshFilterButtons();

    const blockedDiv = document.getElementById('blocked-users');
    if (blockedDiv) {
        blockedDiv.innerHTML = '';
        if (blockedUsers.length > 0) {
            const blockedTitle = document.createElement('h3');
            blockedTitle.textContent = 'Blocked users';
            blockedDiv.appendChild(blockedTitle);
            const blockedTable = document.createElement('table');
            blockedTable.className = 'friends-table';
            for (const principal of blockedUsers) {
                const label = await lookupPersonLabel(actor, principal);
                const row = document.createElement('tr');
                const cell = document.createElement('td');
                renderPerson(cell, label);
                const actions = document.createElement('td');
                const unblockBtn = document.createElement('button');
                unblockBtn.textContent = 'Unblock';
                unblockBtn.style.margin = '5px';
                unblockBtn.addEventListener('click', async () => {
                    const confirmed = await showConfirmDialog({
                        title: 'Unblock user',
                        message: `Unblock ${label.primary}? They will be able to send you friend requests again.`,
                        confirmLabel: 'Unblock',
                        cancelLabel: 'Cancel',
                    });
                    if (!confirmed) return;
                    const result = await actor.unblockPersonalUser(principal);
                    const message = canisterError(result);
                    if (message) {
                        await showNoticeDialog({ title: 'Unblock user', message: 'Error: ' + message });
                        return;
                    }
                    await refreshBlockedUsers();
                    await updateFriendsList();
                });
                actions.appendChild(unblockBtn);
                row.appendChild(cell);
                row.appendChild(actions);
                blockedTable.appendChild(row);
            }
            blockedDiv.appendChild(blockedTable);
        }
    }

    const friendsDropdown = document.getElementById('friends-dropdown');
    if (friendsDropdown) {
        friendsDropdown.innerHTML = '<option value="">Select a friend</option>';
        for (const principal of friends) {
            const label = await lookupPersonLabel(actor, principal);
            const option = document.createElement('option');
            option.value = principal.toText();
            option.textContent = label.primary;
            friendsDropdown.appendChild(option);
        }
    }
}

// Handle Invitation Acceptance on Page Load
export async function handleInvitation() {
    const urlParams = new URLSearchParams(window.location.search);
    const inviteToken = urlParams.get('invite');
    if (inviteToken) {
        let inviterLabel = '';
        try {
            const actor = await getAdministratorActor();
            if (actor && typeof actor.lookupInvitation === 'function') {
                const found = await actor.lookupInvitation(inviteToken);
                const invitation = Array.isArray(found) ? found[0] : found;
                if (invitation?.inviter) {
                    const label = await lookupPersonLabel(actor, invitation.inviter);
                    inviterLabel = label?.primary || '';
                }
            }
        } catch (error) {
            log.warn('Could not look up invite sender:', error);
        }
        const confirmAccept = await showConfirmDialog({
            title: 'Friends',
            message: inviteAcceptMessage(inviterLabel),
            confirmLabel: 'Accept',
            cancelLabel: 'Not now',
        });
        if (confirmAccept) {
            const actor = await getAdministratorActor();
            const result = await actor.acceptFriendInvitation(inviteToken);
            if ('ok' in result) {
                try {
                    const { ensureAdministratorUsername } = await import('../identity/usernameSync.js');
                    const { invalidateUsernameCache } = await import('../identity/principalLabel.js');
                    const principalText = user.getUserPrincipal();
                    if (principalText) {
                        await ensureAdministratorUsername({
                            administrator: actor,
                            principal: Principal.fromText(principalText),
                            storage: typeof localStorage === 'undefined' ? null : localStorage,
                            username: user.getUserName(),
                        });
                        invalidateUsernameCache();
                    }
                } catch (error) {
                    log.warn('Could not register username after invite accept:', error);
                }
                await showNoticeDialog({ title: 'Friends', message: 'Friend request accepted' });
                window.history.replaceState({}, document.title, window.location.pathname);
                await updateFriendsList(); // Refresh list after accepting invitation
            } else {
                await showNoticeDialog({ title: 'Friends', message: 'Error accepting invitation: ' + result.err });
            }
        }
    }
}

export { confirmBlockUser };
