import { initAuth, getIdentity, login, user, updateAccountSwitcher, setupUsername } from '../identity/user.js';
import { updateFriendsList, handleInvitation } from '../social/friends.js';
import { getOwnUserNodeActor, refreshNodeList } from '../nodes/nodeManager.js';
import { applyUsername } from '../identity/usernameSync.js';
import { online } from '../network/peermesh.js';
import { viewerState } from '../runtime/sceneContext.js';
import { showTab } from './tabs.js';
import { refreshAdminAccess } from './adminPanel.js';
import {
    initWalkPrompt,
    shouldPresentSignInScreen,
    showSignInScreen,
} from './guestEntry.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('ui/authScreens');

const startScreen = document.getElementById('start-screen');
const mainMenu = document.getElementById('main-menu');
const connectIIBtn = document.getElementById('connect-ii-btn');
const continueGuestBtn = document.getElementById('continue-guest-btn');

/** Show main menu after a successful login / username setup. */
export function showLoggedInUI() {
    document.getElementById('start-screen').style.display = 'none';
    document.getElementById('username-screen').style.display = 'none';
    document.getElementById('main-menu').style.display = 'flex';
    document.body?.classList.add('main-menu-open');
    const guiLayer = document.getElementById('guiLayer');
    if (guiLayer) guiLayer.style.display = 'none';
    updateAccountSwitcher(false);
    showTab('otherland-tab');
    updateFriendsList();
    refreshAdminAccess();
    online.openPeer();
    import('../runtime/nodeState.js').then(({ nodeSettings }) => {
        nodeSettings.restoreTreehouseHosting();
        nodeSettings.displayNodeConfig();
    }).catch(() => {});
    import('./worldLists.js').then(({ renderWorldLists }) => renderWorldLists()).catch(() => {});
    import('../social/friendsPresence.js').then(({ startPresenceHeartbeat }) => startPresenceHeartbeat()).catch(() => {});
}

function initUsernameSetup() {
    const usernameScreen = document.getElementById('username-screen');
    const username = document.getElementById('username-input');
    const cancelBtn = document.getElementById('cancel-username-btn');
    const saveBtn = document.getElementById('save-username-btn');
    const errorEl = document.getElementById('username-error');

    if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
            const newUsername = username.value.trim();

            if (!newUsername || newUsername.length < 3) {
                errorEl.textContent = 'Username must be at least 3 characters';
                errorEl.style.display = 'block';
                return;
            }

            try {
                const actor = await getOwnUserNodeActor();
                const { getAdministratorActor } = await import('../nodes/nodeManager.js');
                const { Principal } = await import('@icp-sdk/core/principal');
                let administrator = null;
                try {
                    administrator = await getAdministratorActor();
                } catch {
                    administrator = null;
                }
                const principalText = user.getUserPrincipal();
                const outcome = await applyUsername(newUsername, {
                    actor,
                    storage: localStorage,
                    user,
                    administrator,
                    principal: principalText ? Principal.fromText(principalText) : null,
                });
                if (!outcome.ok) {
                    errorEl.textContent = outcome.message;
                    errorEl.style.display = 'block';
                    return;
                }

                log.info('Username set successfully:', newUsername);

                usernameScreen.style.display = 'none';
                showLoggedInUI();

                await updateFriendsList();
                handleInvitation();
            } catch (err) {
                log.error('Failed to save username:', err);
                errorEl.textContent = err && err.message ? err.message : 'Failed to save username. Please try again.';
                errorEl.style.display = 'block';
            }
        });
    }

    if (cancelBtn) {
        cancelBtn.addEventListener('click', async () => {
            const { abortUsernameSetup } = await import('../identity/user.js');
            await abortUsernameSetup();
        });
    }
}

function showGuestMenu() {
    if (startScreen) startScreen.style.display = 'none';
    if (mainMenu) mainMenu.style.display = 'flex';
    document.body?.classList.add('main-menu-open');
    const guiLayer = document.getElementById('guiLayer');
    if (guiLayer) guiLayer.style.display = 'none';
    updateAccountSwitcher(true);
    showTab('otherland-tab', { refreshNetwork: false });
    refreshNodeList();
    updateFriendsList();
    online.openPeer();
    import('../runtime/nodeState.js').then(({ nodeSettings }) => {
        nodeSettings.restoreTreehouseHosting();
        nodeSettings.displayNodeConfig();
    }).catch(() => {});
    handleInvitation();
}

/** Auth start screen, II/guest continue, username setup, and session restore. */
export async function initAuthScreens() {
    initUsernameSetup();
    initWalkPrompt(async () => {
        const element = viewerState.controls && viewerState.controls.domElement;
        if (!element || typeof element.requestPointerLock !== 'function') {
            throw new Error('Pointer lock is unavailable');
        }
        await element.requestPointerLock();
    });

    await initAuth();
    const identity = getIdentity();

    if (identity && !identity.getPrincipal().isAnonymous()) {
        user.setUserPrincipal(identity.getPrincipal().toText());
        const usernameReady = await setupUsername();
        if (usernameReady) {
            showLoggedInUI();
            handleInvitation();
        }
    } else if (shouldPresentSignInScreen(identity, window.location.search)) {
        showSignInScreen();
    }

    if (connectIIBtn) {
        connectIIBtn.addEventListener('click', async () => {
            await login();
        });
    }

    if (continueGuestBtn) {
        continueGuestBtn.addEventListener('click', async () => {
            showGuestMenu();
        });
    }
}
