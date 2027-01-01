/** Internet Identity login, account switcher, and signed-in profile state. */

import { AuthClient } from "@icp-sdk/auth/client";
import { AnonymousIdentity } from "@icp-sdk/core/agent";
import { getOwnUserNodeActor, invalidateActors } from '../nodes/nodeManager.js';
import { syncPendingUsername } from './usernameSync.js';
import { authClientOptions } from '../network/network.js';
import { updateFriendsList, handleInvitation } from '../social/friends.js';
import { showLoggedInUI } from '../ui/menuEvents.js';
import { reportAdministratorUnavailable } from '../network/networkStatus.js';
import { showSignInScreen } from '../ui/guestEntry.js';
import { showNoticeDialog } from '../ui/dialogs.js';
import { createLogger } from '../utils/logger.js';
import { user, setIdentity, setAuthReady, getIdentity as readIdentity } from '../runtime/userState.js';
import { localE2eIdentity } from './e2eIdentity.js';

const log = createLogger('user');

export { user };

// Authentication client instance and identity
let authClient;

// Promise to track authentication readiness
export let authReady = null;

function applyAnonymousIdentity() {
    setIdentity(new AnonymousIdentity());
    user.setUserPrincipal("2vxsx-fae");
}

function applySignedInIdentity(nextIdentity) {
    setIdentity(nextIdentity);
    user.setUserPrincipal(nextIdentity.getPrincipal().toText());
}

function syncIdentityFromAuthStatus() {
    if (!authClient) return;
    const status = authClient.getStatus();
    if (status.state === 'signed-in') return;
    const identity = readIdentity();
    if (!identity || identity.getPrincipal().isAnonymous()) return;
    applyAnonymousIdentity();
    invalidateActors();
}

// Initialize the authentication client
/**
 * Initialize Internet Identity, or a localhost e2e identity when requested.
 * @returns {Promise<*>} Current identity.
 * Side effect: Sets the signed-in or anonymous identity used by canister actors.
 */
export async function initAuth() {
    try {
        const e2eIdentity = localE2eIdentity();
        if (e2eIdentity) {
            applySignedInIdentity(e2eIdentity);
            log.info("Signed in with local e2e identity:", user.getUserPrincipal());
            return readIdentity();
        }
        authClient = new AuthClient(authClientOptions());
        authClient.subscribe(syncIdentityFromAuthStatus);
        if (authClient.isAuthenticated()) {
            applySignedInIdentity(await authClient.getIdentity());
        } else {
            applyAnonymousIdentity();
        }
    } catch (error) {
        log.error("Error initializing auth client:", error);
        applyAnonymousIdentity();
    }
    return readIdentity();
}

// Start authentication immediately and store the promise
authReady = initAuth();
setAuthReady(authReady);

// Get the current identity
/**
 * Return the current identity, which may still be anonymous.
 * @returns {*}
 */
export function getIdentity() {
    const identity = readIdentity();
    if (!identity) {
        log.warn("Identity accessed before initAuth completed");
    }
    return identity;
}

// Trigger Internet Identity login
/**
 * Start Internet Identity sign-in, or reuse the localhost e2e identity.
 * @returns {Promise<*>}
 * Side effect: Invalidates cached actors and may claim admin or set up a username.
 */
export async function login() {
    try {
        const e2eIdentity = localE2eIdentity();
        if (e2eIdentity) {
            applySignedInIdentity(e2eIdentity);
        } else {
            applySignedInIdentity(await authClient.signIn());
        }
        invalidateActors();
        log.info("Logged in with principal:", user.getUserPrincipal());

        try {
            const { claimAdminIfNeeded } = await import('../ui/adminWasm.js');
            await claimAdminIfNeeded();
        } catch (error) {
            reportAdministratorUnavailable(error);
        }

        try {
            const { getAccessibleCanisters, nodeSettings } = await import('../nodes/nodeManager.js');
            await getAccessibleCanisters();
            if (nodeSettings.userOwnedNodes?.length > 0) {
                nodeSettings.nodeId = nodeSettings.userOwnedNodes[0];
                nodeSettings.nodeType = 0;
                nodeSettings.displayNodeConfig?.();
                log.info("Node initialized after II login");
            }
        } catch (e) {
            log.warn("Could not auto-select node after login", e);
        }

        const usernameReady = await setupUsername();

        if (usernameReady) {
            handleInvitation();
            showLoggedInUI();
        }
    } catch (error) {
        log.error("Error during login:", error);
    }
}

// Logout and revert to anonymous identity
/**
 * Sign out, drop cached actors, and return to the guest/sign-in UI.
 * @returns {Promise<void>}
 * Side effect: Clears the auth client session and invalidates actors.
 */
export async function logout() {
    try {
        if (authClient) {
            await authClient.signOut();
        }
        applyAnonymousIdentity();
        invalidateActors();
        const { stopPresenceHeartbeat } = await import('../social/friendsPresence.js');
        stopPresenceHeartbeat();
        log.info("Logged out, reverted to anonymous identity");
    } catch (error) {
        log.error("Error during logout:", error);
    }
}

function showUsernameSetupScreen() {
    document.getElementById('start-screen').style.display = 'none';
    document.getElementById('username-screen').style.display = 'flex';
}

// Setup username. Uses the caller's own node, never the local TreeHouse label.
export async function setupUsername() {
    try {
        const actor = await getOwnUserNodeActor();  // may return null for users without a node yet

        let hasUsername = false;
        let currentUsername = null;

        if (actor) {
            try {
                const result = await actor.getUsername();
                currentUsername = result && result[0] ? result[0] : null;
                hasUsername = !!currentUsername;
            } catch (e) {
                log.warn('Could not read username from actor):', e);
            }
        }

        if (hasUsername) {
            // Username already set → store and continue normally
            localStorage.setItem('username', currentUsername);
            localStorage.setItem('usernameSynced', currentUsername);
            user.setUserName(currentUsername);
            log.info('Username loaded:', currentUsername);
            try {
                const { getAdministratorActor } = await import('../nodes/nodeManager.js');
                const { ensureAdministratorUsername } = await import('./usernameSync.js');
                const { Principal } = await import('@icp-sdk/core/principal');
                const administrator = await getAdministratorActor();
                const principalText = user.getUserPrincipal();
                if (principalText) {
                    await ensureAdministratorUsername({
                        administrator,
                        principal: Principal.fromText(principalText),
                        storage: localStorage,
                        username: currentUsername,
                    });
                }
            } catch (error) {
                log.warn('Could not register username on Administrator:', error);
            }
            return true;  // username ready
        }

        try {
            const { getAdministratorActor } = await import('../nodes/nodeManager.js');
            const { recoverRegisteredUsername } = await import('./usernameSync.js');
            const { Principal } = await import('@icp-sdk/core/principal');
            const administrator = await getAdministratorActor();
            const principalText = user.getUserPrincipal();
            if (principalText) {
                const registered = await recoverRegisteredUsername({
                    administrator,
                    principal: Principal.fromText(principalText),
                });
                if (registered) {
                    localStorage.setItem('username', registered);
                    user.setUserName(registered);
                    if (actor) {
                        await syncPendingUsername({
                            actor,
                            storage: localStorage,
                            notify: (message) => showNoticeDialog({ title: 'Username', message: 'Error: ' + message }),
                        });
                    } else {
                        localStorage.setItem('usernameSynced', registered);
                    }
                    log.info('Username recovered from Administrator:', registered);
                    return true;
                }
            }
        } catch (error) {
            log.warn('Could not recover username from Administrator:', error);
        }

        const storedUsername = localStorage.getItem('username');
        if (storedUsername) {
            user.setUserName(storedUsername);
            if (actor) {
                await syncPendingUsername({
                    actor,
                    storage: localStorage,
                    notify: (message) => showNoticeDialog({ title: 'Username', message: 'Error: ' + message }),
                });
            }
            try {
                const { getAdministratorActor } = await import('../nodes/nodeManager.js');
                const { ensureAdministratorUsername } = await import('./usernameSync.js');
                const { Principal } = await import('@icp-sdk/core/principal');
                const administrator = await getAdministratorActor();
                const principalText = user.getUserPrincipal();
                if (principalText) {
                    await ensureAdministratorUsername({
                        administrator,
                        principal: Principal.fromText(principalText),
                        storage: localStorage,
                        username: storedUsername,
                    });
                }
            } catch (error) {
                log.warn('Could not register stored username on Administrator:', error);
            }
            log.info('Username loaded from this browser:', storedUsername);
            return true;
        }

        // No username yet → show the dedicated screen
        log.info('No username found - showing username setup screen');
        showUsernameSetupScreen();
        return false; // username screen shown
    } catch (error) {
        log.error('Error during username setup:', error);
        const storedUsername = localStorage.getItem('username');
        if (storedUsername) {
            user.setUserName(storedUsername);
            return true;
        }
        showUsernameSetupScreen();
        return false;
    }
}

// Force logout and clear session - used when user aborts username setup
export async function abortUsernameSetup() {
    try {
        if (authClient) {
            await authClient.signOut();
        }
        applyAnonymousIdentity();
        user.setUserName("");
        localStorage.removeItem('username');
        localStorage.removeItem('usernameSynced');
        invalidateActors();
        log.info("Username setup aborted - session cleared, returning to start screen");

        // Force UI back to start screen
        document.getElementById('username-screen').style.display = 'none';
        document.getElementById('main-menu').style.display = 'none';
        showSignInScreen();
    } catch (error) {
        log.error("Error during abort:", error);
    }
}

function accountMark(isGuest) {
    if (isGuest) return 'G';
    const name = (user.getUserName() || '').trim();
    return (name[0] || 'A').toUpperCase();
}

// Unified account switcher - handles Guest and II-logged-in states with action buttons
export function updateAccountSwitcher(isGuest = false) {
    const infoBox = document.getElementById("info-box");
    if (infoBox) infoBox.style.display = 'none';
    import('../ui/appTopbar.js').then(({ refreshAppTopbar }) => refreshAppTopbar({ guest: isGuest })).catch(() => {});
    let icon = document.getElementById('account-icon');
    if (!icon) {
        icon = document.createElement('button');
        icon.id = 'account-icon';
        icon.type = 'button';
        icon.setAttribute('aria-label', 'Account');
        icon.addEventListener('click', () => {
            infoBox.classList.toggle('account-open');
        });
        infoBox.insertBefore(icon, infoBox.firstChild);
    }
    icon.textContent = accountMark(isGuest);

    const accountSwitcher = document.getElementById('account-switcher');
    accountSwitcher.innerHTML = '';

    const container = document.createElement('div');
    container.style.textAlign = 'center';

    if (isGuest) {
        const status = document.createElement('button');
        status.textContent = 'Guest';
        status.style.cursor = 'default';
        container.appendChild(status);

        const loginBtn = document.createElement('button');
        loginBtn.textContent = 'Log in';
        loginBtn.title = 'Login with Internet Identity';
        loginBtn.style.marginTop = '8px';
        loginBtn.addEventListener('click', async () => {
            const { login } = await import('./user.js');
            await login();   // triggers full II flow (will show username screen if needed)
        });
        container.appendChild(loginBtn);
    } else {
        // II Logged-in user
        const username = user.getUserName() && user.getUserName().trim() !== ''
            ? user.getUserName().trim()
            : 'Anonymous';

        const status = document.createElement('button');
        const nameEl = document.createElement('strong');
        nameEl.textContent = username;
        status.appendChild(nameEl);
        status.style.cursor = 'default';
        container.appendChild(status);

        const logoutBtn = document.createElement('button');
        logoutBtn.textContent = 'Logout';
        logoutBtn.style.marginTop = '8px';
        logoutBtn.addEventListener('click', async () => {
            const { logout } = await import('./user.js');
            await logout();
            // Return to clean start screen
            document.getElementById('main-menu').style.display = 'none';
            document.getElementById('info-box').style.display = 'none';
            showSignInScreen();
        });
        container.appendChild(logoutBtn);
    }

    accountSwitcher.appendChild(container);
}

// Function to update and display the user profile
export function updateProfileDisplay() {
    const usernameDisplay = document.getElementById('username-display');
    const principalDisplay = document.getElementById('principal-display');

    usernameDisplay.textContent = user.getUserName() || 'Not set';
    principalDisplay.textContent = user.getUserPrincipal() || 'Not logged in';

    import('../ui/adminClaimDialog.js')
        .then(({ refreshAdminClaimEntry }) => refreshAdminClaimEntry())
        .catch((error) => {
            log.error('Could not refresh admin claim entry:', error);
        });
}