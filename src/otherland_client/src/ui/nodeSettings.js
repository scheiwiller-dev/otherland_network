import { Principal } from '@icp-sdk/core/principal';
import { nodeSettings, getCardinalActor, refreshNodeList } from '../nodeManager.js';
import { user } from '../user.js';
import { showTab } from './tabs.js';
import { lookupPersonLabel, renderPerson } from '../principalLabel.js';
import { showNoticeDialog } from './dialogs.js';
import { friendHasAccess, friendsMissingAccess, principalKey } from '../friendNodes.js';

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

/** Node title, public toggle, and allowed-users list for an owned node. */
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
                const visibility = await actor.getNodeVisibility();
                const isPublic = visibility.length > 0 ? visibility[0] : false;
                document.getElementById('public-toggle').checked = isPublic;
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
}
