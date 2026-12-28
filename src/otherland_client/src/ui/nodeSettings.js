import { Principal } from '@icp-sdk/core/principal';
import { nodeSettings, getAdministratorActor, getUserNodeActor, refreshNodeList, invalidateAccessibleCanistersCache } from '../nodes/nodeManager.js';
import { user } from '../identity/user.js';
import { showTab } from './tabs.js';
import { lookupPersonLabel, renderPerson } from '../identity/principalLabel.js';
import { showConfirmDialog, showNoticeDialog } from './dialogs.js';
import { friendHasAccess, friendsMissingAccess, principalKey } from '../social/friendNodes.js';
import { accessModeKey, accessModeLabel, accessModeVariant } from '../nodes/nodeAccess.js';
import { assignableRolesFor, roleCanAssignAdmin, roleKey, roleLabel, roleVariant } from '../nodes/nodeRoles.js';
import { refreshAvatarPolicyForm } from './avatarPolicyForm.js';
import { showTopBarError, showTopBarNotice, showTopBarProgress, clearTopBarProgress } from './topBarStatus.js';

async function updateNodeSettings() {
    const nodeSettingsBtn = document.getElementById('node-settings-btn');
    if (nodeSettingsBtn) {
        nodeSettingsBtn.click();
    }
}

/** Text from a Motoko `#err`, or null when the call did not fail that way. */
function canisterErrorText(result) {
    if (result && typeof result === 'object' && 'err' in result) {
        return String(result.err);
    }
    return null;
}

/**
 * Run an allow-list or visibility update.
 * `#err` uses the same in-app notice as friend requests. The allow-list reloads only after success.
 */
async function commitNodeAccessChange(action) {
    try {
        const result = await action();
        const message = canisterErrorText(result);
        if (message != null) {
            await showNoticeDialog({ title: 'Node', message: 'Error: ' + message });
            return false;
        }
        invalidateAccessibleCanistersCache();
        updateNodeSettings();
        await refreshNodeList();
        return true;
    } catch (error) {
        const message = error && error.message ? error.message : String(error);
        await showNoticeDialog({ title: 'Node', message: 'Error: ' + message });
        return false;
    }
}

async function resolveAllowlistPrincipal(actor, identifier) {
    const text = String(identifier || '').trim();
    if (!text) return null;
    try {
        return Principal.fromText(text);
    } catch {
        if (!actor.resolveUsername) return null;
        const resolved = await actor.resolveUsername(text);
        return Array.isArray(resolved) ? resolved[0] || null : resolved;
    }
}

async function loadAccessMode(actor) {
    if (actor.getNodeAccessMode) {
        const mode = await actor.getNodeAccessMode();
        if (mode != null && !(Array.isArray(mode) && mode.length === 0)) {
            return accessModeKey(mode);
        }
    }
    const visibility = await actor.getNodeVisibility();
    const isPublic = Array.isArray(visibility) ? visibility[0] : visibility;
    return isPublic ? 'public' : 'allowlist';
}

async function renderNodeRoles(administrator, allowedUsers) {
    const host = document.getElementById('node-roles-list');
    if (!host) return;
    host.innerHTML = '';
    const ownerPrincipal = user.getUserPrincipal();
    const actorRole = nodeSettings.nodeType === 2 ? 'owner' : (nodeSettings.nodeRole || 'user');
    const roles = nodeSettings.nodeType === 3 && typeof administrator.getNodeRolesFor === 'function' && nodeSettings.nodeOwnerPrincipal
        ? await administrator.getNodeRolesFor((await import('@icp-sdk/core/principal')).Principal.fromText(nodeSettings.nodeOwnerPrincipal))
        : (typeof administrator.getNodeRoles === 'function' ? await administrator.getNodeRoles() : []);
    const roleByUser = new Map((roles || []).map(([principal, role]) => [principal.toText(), roleKey(role)]));
    const users = (allowedUsers || []).filter((principal) => principal.toText() !== ownerPrincipal);
    const assignable = assignableRolesFor(actorRole);
    if (!users.length) {
        host.textContent = 'Allow someone first, then assign Administrator, Builder, User, or Guest.';
        return;
    }
    for (const principal of users) {
        const row = document.createElement('div');
        row.className = 'node-role-row';
        renderPerson(row, await lookupPersonLabel(administrator, principal));
        const current = roleByUser.get(principal.toText()) || 'user';
        const select = document.createElement('select');
        select.setAttribute('aria-label', `Role for ${principal.toText()}`);
        const options = assignable.includes(current) || current === 'admin'
            ? [...new Set([current, ...assignable])]
            : assignable;
        for (const role of options) {
            const option = document.createElement('option');
            option.value = role;
            option.textContent = roleLabel(role);
            if (role === 'admin' && !roleCanAssignAdmin(actorRole) && current !== 'admin') {
                option.disabled = true;
            }
            select.appendChild(option);
        }
        select.value = current;
        select.disabled = current === 'admin' && !roleCanAssignAdmin(actorRole);
        select.addEventListener('change', async () => {
            const next = select.value;
            const confirmed = await showConfirmDialog({
                title: 'Change node role',
                message: `Set this user to ${roleLabel(next)}? Administrators manage the world except assigning Administrators. Builders edit once the world is empty or flagged for Editing. Users can visit and interact. Guests can walk and look only.`,
                confirmLabel: 'Save role',
                cancelLabel: 'Cancel',
            });
            if (!confirmed) {
                select.value = current;
                return;
            }
            await commitNodeAccessChange(() => {
                if (nodeSettings.nodeType === 3 && administrator.setNodeRoleFor && nodeSettings.nodeOwnerPrincipal) {
                    return import('@icp-sdk/core/principal').then(({ Principal }) => (
                        administrator.setNodeRoleFor(Principal.fromText(nodeSettings.nodeOwnerPrincipal), principal, roleVariant(next))
                    ));
                }
                return administrator.setNodeRole(principal, roleVariant(next));
            });
        });
        row.appendChild(select);
        host.appendChild(row);
    }
}

async function renderSessionPlayers() {
    const host = document.getElementById('node-session-players');
    if (!host) return;
    host.innerHTML = '';
    try {
        const actor = await getUserNodeActor();
        const administrator = await getAdministratorActor();
        if (!actor?.getSessionPlayers) {
            host.textContent = 'Live session list is unavailable on this node.';
            return;
        }
        const players = await actor.getSessionPlayers();
        if (!players.length) {
            host.textContent = 'Nobody is on this node right now.';
            return;
        }
        const list = document.createElement('ul');
        for (const player of players) {
            const principal = player.principal || player[0];
            if (!principal) continue;
            if (principal.toText() === user.getUserPrincipal()) continue;
            const item = document.createElement('li');
            const label = await lookupPersonLabel(administrator, principal);
            renderPerson(item, label);
            const kickBtn = document.createElement('button');
            kickBtn.textContent = 'Kick';
            kickBtn.addEventListener('click', async () => {
                const confirmed = await showConfirmDialog({
                    title: 'Kick visitor',
                    message: `Kick ${label.primary} from this node?`,
                    confirmLabel: 'Kick',
                    cancelLabel: 'Cancel',
                    danger: true,
                });
                if (!confirmed) return;
                const result = await actor.kickUser(principal);
                const message = canisterErrorText(result);
                if (message) {
                    await showNoticeDialog({ title: 'Kick visitor', message: 'Error: ' + message });
                    return;
                }
                await renderSessionPlayers();
            });
            const banBtn = document.createElement('button');
            banBtn.textContent = 'Ban';
            banBtn.addEventListener('click', async () => {
                const confirmed = await showConfirmDialog({
                    title: 'Ban visitor',
                    message: `Ban ${label.primary} from this node? They will be removed and cannot rejoin until unbanned.`,
                    confirmLabel: 'Ban',
                    cancelLabel: 'Cancel',
                    danger: true,
                });
                if (!confirmed) return;
                const result = await actor.banUser(principal);
                const message = canisterErrorText(result);
                if (message) {
                    await showNoticeDialog({ title: 'Ban visitor', message: 'Error: ' + message });
                    return;
                }
                await renderSessionPlayers();
                await renderBannedUsers();
            });
            item.appendChild(kickBtn);
            item.appendChild(banBtn);
            list.appendChild(item);
        }
        host.appendChild(list);
    } catch (error) {
        host.textContent = error && error.message ? error.message : 'Could not load players.';
    }
}

async function renderBannedUsers() {
    const host = document.getElementById('node-banned-users');
    if (!host) return;
    host.innerHTML = '';
    try {
        const actor = await getUserNodeActor();
        const administrator = await getAdministratorActor();
        if (!actor?.getBannedUsers) {
            host.textContent = 'Ban list is unavailable on this node.';
            return;
        }
        const banned = await actor.getBannedUsers();
        if (!banned.length) {
            host.textContent = 'No banned users.';
            return;
        }
        const list = document.createElement('ul');
        for (const principal of banned) {
            const item = document.createElement('li');
            const label = await lookupPersonLabel(administrator, principal);
            renderPerson(item, label);
            const unbanBtn = document.createElement('button');
            unbanBtn.textContent = 'Unban';
            unbanBtn.addEventListener('click', async () => {
                const confirmed = await showConfirmDialog({
                    title: 'Unban visitor',
                    message: `Unban ${label.primary}? They can request or use node access again.`,
                    confirmLabel: 'Unban',
                    cancelLabel: 'Cancel',
                });
                if (!confirmed) return;
                const result = await actor.unbanUser(principal);
                const message = canisterErrorText(result);
                if (message) {
                    await showNoticeDialog({ title: 'Unban visitor', message: 'Error: ' + message });
                    return;
                }
                await renderBannedUsers();
            });
            item.appendChild(unbanBtn);
            list.appendChild(item);
        }
        host.appendChild(list);
    } catch (error) {
        host.textContent = error && error.message ? error.message : 'Could not load banned users.';
    }
}

async function renderNodeUpgradeControls(administrator) {
    const panel = document.getElementById('node-upgrade-panel');
    const toggle = document.getElementById('node-auto-upgrade-toggle');
    const status = document.getElementById('node-upgrade-status');
    const ownerView = nodeSettings.nodeType === 2;
    if (panel) panel.style.display = ownerView ? '' : 'none';
    if (!ownerView || !toggle) return;
    if (status) status.textContent = '';
    try {
        if (typeof administrator.getNodeAutoUpgrade === 'function') {
            const current = await administrator.getNodeAutoUpgrade();
            const enabled = Array.isArray(current) ? Boolean(current[0]) : Boolean(current);
            toggle.checked = enabled;
        } else {
            toggle.checked = false;
        }
    } catch (error) {
        if (status) status.textContent = error && error.message ? error.message : 'Could not read auto-upgrade.';
    }
}

async function upgradeCurrentNode() {
    const status = document.getElementById('node-upgrade-status');
    if (nodeSettings.nodeType !== 2) {
        await showNoticeDialog({ title: 'Upgrade Node', message: 'Only the node owner can upgrade this canister.' });
        return;
    }
    showTopBarProgress({ id: 'node-upgrade', label: 'Upgrading node…' });
    if (status) status.textContent = 'Upgrading node…';
    try {
        const actor = await getAdministratorActor();
        const result = typeof actor.upgradeNode === 'function' && nodeSettings.nodeId
            ? await actor.upgradeNode(Principal.fromText(nodeSettings.nodeId))
            : await actor.upgradeCanister();
        const message = canisterErrorText(result);
        clearTopBarProgress('node-upgrade');
        if (message) {
            if (status) status.textContent = message;
            showTopBarError(message);
            await showNoticeDialog({ title: 'Upgrade Node', message: 'Error: ' + message });
            return;
        }
        if (status) status.textContent = 'Node upgraded.';
        showTopBarNotice('Node upgraded.');
    } catch (error) {
        const message = error && error.message ? error.message : String(error);
        clearTopBarProgress('node-upgrade');
        if (status) status.textContent = message;
        showTopBarError(message);
        await showNoticeDialog({ title: 'Upgrade Node', message: 'Error: ' + message });
    }
}

async function setCurrentNodeAutoUpgrade(enabled) {
    const status = document.getElementById('node-upgrade-status');
    const toggle = document.getElementById('node-auto-upgrade-toggle');
    if (nodeSettings.nodeType !== 2) {
        if (toggle) toggle.checked = !enabled;
        await showNoticeDialog({ title: 'Auto-upgrade', message: 'Only the node owner can change auto-upgrade.' });
        return;
    }
    try {
        const actor = await getAdministratorActor();
        const message = canisterErrorText(await actor.setNodeAutoUpgrade(enabled));
        if (message) {
            if (toggle) toggle.checked = !enabled;
            if (status) status.textContent = message;
            showTopBarError(message);
            await showNoticeDialog({ title: 'Auto-upgrade', message: 'Error: ' + message });
            return;
        }
        const text = enabled ? 'Auto-upgrade is on.' : 'Auto-upgrade is off.';
        if (status) status.textContent = text;
        showTopBarNotice(text);
    } catch (error) {
        const message = error && error.message ? error.message : String(error);
        if (toggle) toggle.checked = !enabled;
        if (status) status.textContent = message;
        showTopBarError(message);
        await showNoticeDialog({ title: 'Auto-upgrade', message: 'Error: ' + message });
    }
}

/** Node title, access mode, allow-list, and private access requests for an owned node. */
export function initNodeSettings() {
    const nodeSettingsBtn = document.getElementById('node-settings-btn');
    if (nodeSettingsBtn) {
        nodeSettingsBtn.addEventListener('click', async () => {
            if (nodeSettings.nodeType == 2 || (nodeSettings.nodeType == 3 && nodeSettings.canManageWorld)) {
                showTab('node-settings-tab');
                refreshAvatarPolicyForm({
                    mode: 'node-avatar-mode',
                    viewer: 'node-allow-viewer',
                    save: 'node-avatar-policy-save',
                }).catch(() => {});
                import('./standardAvatarsPanel.js').then(({ initStandardAvatarsPanel }) => initStandardAvatarsPanel()).catch(() => {});
                const actor = await getAdministratorActor();
                const titleInput = document.getElementById('node-title-input');
                const titleError = document.getElementById('node-title-error');
                if (titleError) titleError.textContent = '';
                if (titleInput && actor.getNodeTitle) {
                    const current = await actor.getNodeTitle();
                    titleInput.value = Array.isArray(current) && current.length ? String(current[0]) : '';
                }
                const mode = await loadAccessMode(actor);
                const modeSelect = document.getElementById('node-access-mode');
                if (modeSelect) modeSelect.value = mode;
                const publicToggle = document.getElementById('public-toggle');
                if (publicToggle) publicToggle.checked = mode === 'public';
                const allowedUsers = nodeSettings.nodeType === 3 && actor.getAllowedUsersFor && nodeSettings.nodeOwnerPrincipal
                    ? await actor.getAllowedUsersFor(Principal.fromText(nodeSettings.nodeOwnerPrincipal))
                    : await actor.getAllowedUsers();
                const allowedList = document.getElementById('allowed-users-list');
                allowedList.innerHTML = '';
                for (const principal of allowedUsers) {
                    if (principal.toText() === user.getUserPrincipal()) continue;
                    const li = document.createElement('li');
                    renderPerson(li, await lookupPersonLabel(actor, principal));
                    const removeBtn = document.createElement('button');
                    removeBtn.textContent = 'Remove';
                    removeBtn.addEventListener('click', async () => {
                        await commitNodeAccessChange(() => actor.removeAllowed(principal));
                    });
                    li.appendChild(removeBtn);
                    allowedList.appendChild(li);
                }
                const friends = await actor.getFriends();
                const friendsDropdown = document.getElementById('friends-dropdown');
                friendsDropdown.innerHTML = '<option value="">Select a friend</option>';
                const accessList = document.getElementById('node-friends-access-list');
                if (accessList) accessList.innerHTML = '';
                for (const friend of friends) {
                    const label = await lookupPersonLabel(actor, friend);
                    const hasAccess = friendHasAccess(friend, allowedUsers);
                    const option = document.createElement('option');
                    option.value = friend.toText();
                    option.textContent = hasAccess ? `${label.primary} (has access)` : label.primary;
                    friendsDropdown.appendChild(option);
                    if (accessList) {
                        const item = document.createElement('li');
                        renderPerson(item, label);
                        if (hasAccess) {
                            const badge = document.createElement('span');
                            badge.className = 'access-badge';
                            badge.textContent = 'Has access';
                            item.appendChild(badge);
                        }
                        accessList.appendChild(item);
                    }
                }
                await renderNodeRoles(actor, allowedUsers);
                await renderSessionPlayers();
                await renderBannedUsers();
                await renderNodeUpgradeControls(actor);
                const requestsHost = document.getElementById('node-access-requests');
                if (requestsHost && actor.getNodeAccessRequests) {
                    requestsHost.innerHTML = '';
                    const requests = await actor.getNodeAccessRequests();
                    if (!requests.length) {
                        requestsHost.textContent = 'No pending access requests.';
                    } else {
                        const list = document.createElement('ul');
                        for (const request of requests) {
                            const item = document.createElement('li');
                            renderPerson(item, await lookupPersonLabel(actor, request.from));
                            const approveBtn = document.createElement('button');
                            approveBtn.textContent = 'Approve';
                            approveBtn.addEventListener('click', async () => {
                                await commitNodeAccessChange(() => actor.respondToNodeAccessRequest(request.from, true));
                            });
                            const denyBtn = document.createElement('button');
                            denyBtn.textContent = 'Deny';
                            denyBtn.addEventListener('click', async () => {
                                const confirmed = await showConfirmDialog({
                                    title: 'Deny access',
                                    message: 'Deny this access request?',
                                    confirmLabel: 'Deny',
                                    cancelLabel: 'Cancel',
                                    danger: true,
                                });
                                if (!confirmed) return;
                                await commitNodeAccessChange(() => actor.respondToNodeAccessRequest(request.from, false));
                            });
                            item.appendChild(approveBtn);
                            item.appendChild(denyBtn);
                            list.appendChild(item);
                        }
                        requestsHost.appendChild(list);
                    }
                }
            }
        });
    }

    const saveTitleBtn = document.getElementById('save-node-title-btn');
    if (saveTitleBtn) {
        saveTitleBtn.addEventListener('click', async () => {
            const input = document.getElementById('node-title-input');
            const error = document.getElementById('node-title-error');
            if (!input || nodeSettings.nodeType != 2) return;
            if (error) error.textContent = '';
            const title = input.value.trim();
            try {
                const actor = await getAdministratorActor();
                const message = canisterErrorText(await actor.setNodeTitle(title));
                if (message) {
                    if (error) error.textContent = message;
                    return;
                }
                const { applySavedNodeTitle } = await import('../nodes/nodeTitleState.js');
                applySavedNodeTitle(nodeSettings, title);
                const { refreshAppTopbar } = await import('./appTopbar.js');
                refreshAppTopbar();
                await refreshNodeList();
                applySavedNodeTitle(nodeSettings, title);
                refreshAppTopbar();
            } catch (err) {
                if (error) error.textContent = err && err.message ? err.message : String(err);
            }
        });
    }

    const modeSelect = document.getElementById('node-access-mode');
    if (modeSelect) {
        let applyingMode = false;
        modeSelect.addEventListener('change', async (e) => {
            if (applyingMode) return;
            const previous = e.target.dataset.previous || 'allowlist';
            const actor = await getAdministratorActor();
            const next = e.target.value;
            const ok = await commitNodeAccessChange(() => {
                if (actor.setNodeAccessMode) {
                    return actor.setNodeAccessMode(accessModeVariant(next));
                }
                return actor.setNodeVisibility(next === 'public');
            });
            if (!ok) {
                applyingMode = true;
                e.target.value = previous;
                applyingMode = false;
            } else {
                e.target.dataset.previous = next;
                const publicToggle = document.getElementById('public-toggle');
                if (publicToggle) publicToggle.checked = next === 'public';
            }
        });
        modeSelect.addEventListener('focus', (e) => {
            e.target.dataset.previous = e.target.value;
        });
    }

    const publicToggle = document.getElementById('public-toggle');
    if (publicToggle) {
        // Skip the change event fired while restoring the checkbox after a failed update.
        let applyingVisibility = false;
        publicToggle.addEventListener('change', async (e) => {
            if (applyingVisibility) return;
            const previous = !e.target.checked;
            const actor = await getAdministratorActor();
            const ok = await commitNodeAccessChange(() => actor.setNodeVisibility(e.target.checked));
            if (!ok) {
                applyingVisibility = true;
                e.target.checked = previous;
                applyingVisibility = false;
            }
        });
    }

    const addFriendAccessBtn = document.getElementById('add-friend-access-btn');
    if (addFriendAccessBtn) {
        addFriendAccessBtn.addEventListener('click', async () => {
            const friendPrincipalText = document.getElementById('friends-dropdown').value;
            if (!friendPrincipalText) return;
            if (!nodeSettings.nodeId) {
                await showNoticeDialog({ title: 'Node', message: 'Error: Not connected to a node' });
                return;
            }
            const actor = await getAdministratorActor();
            await commitNodeAccessChange(() => {
                const nodeId = Principal.fromText(nodeSettings.nodeId);
                const friendPrincipal = Principal.fromText(friendPrincipalText);
                return actor.addAllowedUser(nodeId, friendPrincipal);
            });
        });
    }

    const addAllowlistBtn = document.getElementById('add-allowlist-btn');
    if (addAllowlistBtn) {
        addAllowlistBtn.addEventListener('click', async () => {
            const input = document.getElementById('allowlist-identifier-input');
            const identifier = input && input.value.trim();
            if (!identifier) return;
            if (!nodeSettings.nodeId) {
                await showNoticeDialog({ title: 'Node', message: 'Error: Not connected to a node' });
                return;
            }
            const actor = await getAdministratorActor();
            const principal = await resolveAllowlistPrincipal(actor, identifier);
            if (!principal) {
                await showNoticeDialog({ title: 'Node', message: 'Username not found or invalid principal.' });
                return;
            }
            const ok = await commitNodeAccessChange(() => {
                const nodeId = Principal.fromText(nodeSettings.nodeId);
                return actor.addAllowedUser(nodeId, principal);
            });
            if (ok && input) input.value = '';
        });
    }

    const allowAllFriendsBtn = document.getElementById('allow-all-friends-btn');
    if (allowAllFriendsBtn) {
        allowAllFriendsBtn.addEventListener('click', async () => {
            if (!nodeSettings.nodeId) {
                await showNoticeDialog({ title: 'Node', message: 'Error: Not connected to a node' });
                return;
            }
            const actor = await getAdministratorActor();
            const friends = await actor.getFriends();
            const allowedUsers = await actor.getAllowedUsers();
            const missing = friendsMissingAccess(friends, allowedUsers, user.getUserPrincipal());
            if (!missing.length) {
                await showNoticeDialog({
                    title: 'Node',
                    message: 'Every friend already has access to this node.',
                });
                return;
            }
            const nodeId = Principal.fromText(nodeSettings.nodeId);
            const principals = missing.map((friend) => (
                typeof friend.toText === 'function' ? friend : Principal.fromText(principalKey(friend))
            ));
            if (typeof actor.addAllowedUsers === 'function') {
                const ok = await commitNodeAccessChange(() => actor.addAllowedUsers(nodeId, principals));
                if (!ok) return;
                await showNoticeDialog({
                    title: 'Node',
                    message: principals.length === 1
                        ? '1 friend can now visit this node.'
                        : `${principals.length} friends can now visit this node.`,
                });
                return;
            }
            let added = 0;
            for (const friendPrincipal of principals) {
                const ok = await commitNodeAccessChange(() => actor.addAllowedUser(nodeId, friendPrincipal));
                if (!ok) return;
                added += 1;
            }
            if (added) {
                await showNoticeDialog({
                    title: 'Node',
                    message: added === 1
                        ? '1 friend can now visit this node.'
                        : `${added} friends can now visit this node.`,
                });
            }
        });
    }

    const upgradeBtn = document.getElementById('node-upgrade-btn');
    if (upgradeBtn) {
        upgradeBtn.addEventListener('click', () => {
            upgradeCurrentNode().catch(() => {});
        });
    }

    const autoUpgradeToggle = document.getElementById('node-auto-upgrade-toggle');
    if (autoUpgradeToggle) {
        autoUpgradeToggle.addEventListener('change', (event) => {
            setCurrentNodeAutoUpgrade(Boolean(event.target.checked)).catch(() => {});
        });
    }

    const requestAccessBtn = document.getElementById('request-node-access-btn');
    if (requestAccessBtn) {
        requestAccessBtn.addEventListener('click', async () => {
            const input = document.getElementById('request-node-access-input');
            const identifier = input && input.value.trim();
            if (!identifier) return;
            try {
                const actor = await getAdministratorActor();
                const result = await actor.requestNodeAccess(identifier);
                const message = canisterErrorText(result);
                await showNoticeDialog({
                    title: 'Request access',
                    message: message ? 'Error: ' + message : 'Access request sent.',
                });
                if (!message && input) input.value = '';
            } catch (error) {
                const message = error && error.message ? error.message : String(error);
                await showNoticeDialog({ title: 'Request access', message: 'Error: ' + message });
            }
        });
    }
}
