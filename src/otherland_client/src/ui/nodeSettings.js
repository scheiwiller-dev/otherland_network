import { Principal } from '@icp-sdk/core/principal';
import { nodeSettings, getCardinalActor, refreshNodeList } from '../nodeManager.js';
import { user } from '../user.js';
import { showTab } from './tabs.js';
import { lookupPersonLabel, renderPerson } from '../principalLabel.js';
import { showConfirmDialog, showNoticeDialog } from './dialogs.js';
import { friendHasAccess, friendsMissingAccess, principalKey } from '../friendNodes.js';
import { accessModeKey, accessModeLabel, accessModeVariant } from '../nodeAccess.js';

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
        updateNodeSettings();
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

/** Node title, access mode, allow-list, and private access requests for an owned node. */
export function initNodeSettings() {
    const nodeSettingsBtn = document.getElementById('node-settings-btn');
    if (nodeSettingsBtn) {
        nodeSettingsBtn.addEventListener('click', async () => {
            if (nodeSettings.nodeType == 2) {
                showTab('node-settings-tab');
                const actor = await getCardinalActor();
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
                const allowedUsers = await actor.getAllowedUsers();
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
                const actor = await getCardinalActor();
                const message = canisterErrorText(await actor.setNodeTitle(title));
                if (message) {
                    if (error) error.textContent = message;
                    return;
                }
                await refreshNodeList();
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
            const actor = await getCardinalActor();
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
            const actor = await getCardinalActor();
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
            const actor = await getCardinalActor();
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
            const actor = await getCardinalActor();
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
            const actor = await getCardinalActor();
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
            let added = 0;
            for (const friend of missing) {
                const friendPrincipal = typeof friend.toText === 'function'
                    ? friend
                    : Principal.fromText(principalKey(friend));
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

    const requestAccessBtn = document.getElementById('request-node-access-btn');
    if (requestAccessBtn) {
        requestAccessBtn.addEventListener('click', async () => {
            const input = document.getElementById('request-node-access-input');
            const identifier = input && input.value.trim();
            if (!identifier) return;
            try {
                const actor = await getCardinalActor();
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
