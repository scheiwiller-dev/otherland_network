/** Permanent app top bar for menu and live 3D. Hidden on the start screen and in Editor Mode. */
import { nodeSettings } from '../runtime/nodeState.js';
import { user } from '../runtime/userState.js';
import { currentLifecycle } from '../world/worldRuntime.js';
import { loadTreehouseLifecycle } from '../storage/treehouseStore.js';
import { applyStatusBadge, deriveWorldStatus, WORLD_STATUS } from '../world/worldStatus.js';
import { nodeHeading } from '../nodes/nodeListLabel.js';
import { formatTopbarIdentity, DEFAULT_REGISTRY_NAME } from '../nodes/directory/registryDisplay.js';
import { getActiveDirectory, onActiveDirectoryChange } from '../nodes/directory/directoryRegistry.js';
import { isDirectoryReachable, onDirectoryReachabilityChange } from '../network/networkStatus.js';
import { initTopBarStatus } from './topBarStatus.js';

function activeRegistryLabel() {
    const active = getActiveDirectory();
    return String(active?.label || active?.name || DEFAULT_REGISTRY_NAME).trim() || DEFAULT_REGISTRY_NAME;
}

function startScreenVisible() {
    const start = document.getElementById('start-screen');
    const username = document.getElementById('username-screen');
    const startShown = start && start.style.display !== 'none' && !start.classList.contains('hidden');
    const usernameShown = username && username.style.display === 'flex';
    return Boolean(startShown || usernameShown);
}

function liveMode() {
    const gui = document.getElementById('guiLayer');
    return Boolean(gui && gui.style.display && gui.style.display !== 'none');
}

function activeWorldName() {
    const type = nodeSettings.nodeType;
    if (type === 0) return 'My TreeHouse';
    if (type === 1) {
        if (nodeSettings.nodeOwner) return `TreeHouse of ${nodeSettings.nodeOwner}`;
        if (nodeSettings.remoteTreehouseLabel) return nodeSettings.remoteTreehouseLabel;
        return 'Friend TreeHouse';
    }
    if (nodeSettings.nodeTitle) return nodeSettings.nodeTitle;
    const match = (nodeSettings.availableNodes || []).find((node) => node.canisterId === nodeSettings.nodeId);
    if (match) return nodeHeading(match);
    if (type === 2) return 'My Node';
    if (type === 3) return nodeSettings.nodeOwnerPrincipal || nodeSettings.nodeId || 'User Node';
    return 'Otherland';
}

/**
 * Current world status.
 * @returns {*}
 */
export function currentWorldStatus() {
    if (!nodeSettings.worldConnected && !liveMode()) {
        return isDirectoryReachable() ? WORLD_STATUS.ONLINE : WORLD_STATUS.OFFLINE;
    }
    const type = nodeSettings.nodeType;
    const phase = currentLifecycle().phase;
    if (type === 0 || type === 1) {
        const ownerInsideOwnTreehouse = type === 0 && liveMode();
        return deriveWorldStatus({
            kind: 'treehouse',
            hostingOpen: type === 1 || ownerInsideOwnTreehouse || Boolean(nodeSettings.peerNetworkAllowed),
            reachable: true,
            phase,
        });
    }
    return deriveWorldStatus({
        kind: 'node',
        reachable: Boolean(nodeSettings.nodeId),
        phase,
    });
}

/**
 * Current topbar title.
 * @returns {*}
 */
export function currentTopbarTitle() {
    const worldConnected = Boolean(nodeSettings.worldConnected) || liveMode();
    return formatTopbarIdentity({
        worldConnected,
        worldTitle: activeWorldName(),
        registryReachable: isDirectoryReachable(),
        registryName: activeRegistryLabel(),
    }).title;
}

/**
 * Refresh app topbar.
 * @param {object} options Fields: guest.
 * @returns {void}
 */
export function refreshAppTopbar({ guest = null } = {}) {
    if (typeof document === 'undefined') return;
    const bar = document.getElementById('app-topbar');
    if (!bar) return;
    const editor = document.body?.classList.contains('editor-mode-active');
    const hide = startScreenVisible() || editor;
    bar.classList.toggle('hidden', hide);
    bar.classList.toggle('is-live', !hide && liveMode());
    bar.classList.toggle('is-menu', !hide && !liveMode());

    const name = document.getElementById('app-topbar-world');
    if (name) name.textContent = currentTopbarTitle();
    const status = currentWorldStatus();
    applyStatusBadge(document.getElementById('app-topbar-status'), status);
    const treehousePhase = (nodeSettings.nodeType === 0 || nodeSettings.nodeType === 1)
        ? currentLifecycle().phase
        : loadTreehouseLifecycle().phase;
    applyStatusBadge(document.getElementById('treehouse-status-badge'), deriveWorldStatus({
        kind: 'treehouse',
        hostingOpen: Boolean(nodeSettings.peerNetworkAllowed)
            || (nodeSettings.worldConnected && nodeSettings.nodeType === 1)
            || (nodeSettings.nodeType === 0 && liveMode()),
        reachable: true,
        phase: treehousePhase,
    }));
    const nodePhase = (nodeSettings.nodeType === 2 || nodeSettings.nodeType === 3)
        ? currentLifecycle().phase
        : 'live';
    applyStatusBadge(document.getElementById('node-settings-status-badge'), deriveWorldStatus({
        kind: 'node',
        reachable: Boolean(nodeSettings.userOwnedNodes?.[0] || nodeSettings.nodeId),
        phase: nodePhase,
    }));

    const identity = document.getElementById('app-topbar-user');
    const mark = document.getElementById('app-topbar-mark');
    const isGuest = guest == null ? !user.getUserName() && (!user.getUserPrincipal() || user.getUserPrincipal() === '2vxsx-fae') : guest;
    const label = isGuest ? 'Guest' : (user.getUserName() || 'Account');
    if (identity) identity.textContent = label;
    if (mark) mark.textContent = (label[0] || 'G').toUpperCase();

    const authBtn = document.getElementById('app-topbar-auth');
    if (authBtn) authBtn.textContent = isGuest ? 'Sign In' : 'Logout';
    const menuBtn = document.getElementById('app-topbar-menu');
    if (menuBtn) menuBtn.classList.toggle('hidden', !liveMode());
    const profileBtn = document.getElementById('app-topbar-profile');
    if (profileBtn) profileBtn.classList.toggle('hidden', liveMode());
}

/**
 * Initialize app topbar.
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function initAppTopbar() {
    if (typeof document === 'undefined') return;
    const bar = document.getElementById('app-topbar');
    if (!bar || bar.dataset.bound === '1') {
        initTopBarStatus();
        refreshAppTopbar();
        return;
    }
    bar.dataset.bound = '1';
    onDirectoryReachabilityChange(() => refreshAppTopbar());
    onActiveDirectoryChange(() => refreshAppTopbar());
    document.getElementById('app-topbar-profile')?.addEventListener('click', () => {
        document.getElementById('profile-btn')?.click();
        document.getElementById('main-menu') && (document.getElementById('main-menu').style.display = 'flex');
    });
    document.getElementById('app-topbar-auth')?.addEventListener('click', async () => {
        const guest = document.getElementById('app-topbar-auth')?.textContent === 'Sign In';
        if (guest) {
            const { login } = await import('../identity/user.js');
            await login();
            return;
        }
        const { logout } = await import('../identity/user.js');
        await logout();
        document.getElementById('main-menu').style.display = 'none';
        const { showSignInScreen } = await import('./guestEntry.js');
        showSignInScreen();
        refreshAppTopbar({ guest: true });
    });
    document.getElementById('app-topbar-menu')?.addEventListener('click', async () => {
        const { escButtonPress } = await import('./gameMenu.js');
        escButtonPress();
    });
    initTopBarStatus();
    refreshAppTopbar();
}
