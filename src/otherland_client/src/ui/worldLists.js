/** Render the TreeHouse and Network Nodes tables, owner highlights, and pagination. */
import { nodeSettings } from '../runtime/nodeState.js';
import { user } from '../runtime/userState.js';
import { nodeHeading, nodePrincipalSubtext, ownerLine } from '../nodes/nodeListLabel.js';
import { nodeDirectoryRow } from '../nodes/directory/nodeDirectory.js';
import { paginateList } from './lists/listPagination.js';
import { DIRECTORY_PAGE_SIZE, directoryFilterActive } from '../nodes/directory/directoryPage.js';
import { isBuiltinDirectoryActive } from '../nodes/directory/directoryRegistry.js';
import { isOwnedNode, isOwnedTreehouse, ownerBadgeHtml, ownerRowClass } from '../nodes/ownerHighlight.js';
import { buildTreehouseEntries, treehouseEntryConnected } from '../treehouse/treehouseDirectory.js';
import { applyTreehouseFriendMeta } from '../treehouse/treehouseHosts.js';
import { loadVisitedTreehouses, forgetVisitedTreehouse } from '../treehouse/visitedTreehouses.js';
import { connectButtonLabel } from '../world/worldConnection.js';
import { currentWorldConnection } from '../world/worldConnectionRuntime.js';
import { applyListFilter, getListFilter } from './lists/listFilters.js';
import { showConfirmDialog } from './dialogs.js';
import { refreshFilterButtons, showListFilterDialog } from './listFilterDialog.js';

const TREEHOUSE_COLUMNS = ['TreeHouse', 'Host', 'Status', 'Connect'];
const NODE_COLUMNS = ['Node', 'Owner', 'Cycles', 'Status', 'Connect'];

let treehousePage = 1;
let nodePage = 1;
let lastTreehouseFocus = '';
let lastNodeFocus = '';
let treehouseRenderId = 0;
let nodeRenderId = 0;
let controlsBound = false;

function invitePeerId() {
    if (typeof window === 'undefined') return '';
    try {
        return new URLSearchParams(window.location.search).get('peerId') || '';
    } catch {
        return '';
    }
}

function ensureTable(table, columns) {
    if (!table) return;
    let header = table.querySelector('tr');
    if (!header) {
        header = document.createElement('tr');
        table.appendChild(header);
    }
    header.innerHTML = '';
    for (const column of columns) {
        const th = document.createElement('th');
        const p = document.createElement('p');
        p.textContent = column;
        th.appendChild(p);
        header.appendChild(th);
    }
}

function clearDataRows(table) {
    if (!table) return;
    const rows = table.querySelectorAll('tr');
    for (let i = 1; i < rows.length; i += 1) rows[i].remove();
}

function renderPager(hostId, page, onChange) {
    const host = document.getElementById(hostId);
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
    prev.addEventListener('click', () => onChange(page.page - 1));
    const label = document.createElement('span');
    label.className = 'list-page-label';
    label.textContent = page.label;
    const next = document.createElement('button');
    next.type = 'button';
    next.textContent = 'Next';
    next.disabled = !page.hasNext;
    next.addEventListener('click', () => onChange(page.page + 1));
    host.append(prev, label, next);
}

function appendOwnerCell(tr, text, owned) {
    const td = document.createElement('td');
    td.textContent = text;
    if (owned) td.insertAdjacentHTML('beforeend', ` ${ownerBadgeHtml(true)}`);
    tr.appendChild(td);
}

function statusBadge(statusKey, label) {
    const span = document.createElement('span');
    span.className = `world-status-badge is-${statusKey}`;
    span.textContent = label;
    return span;
}

function friendBadgeHtml() {
    return '<span class="friend-pill">Friend</span>';
}

/**
 * Refresh world action buttons.
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function refreshWorldActionButtons() {
    if (typeof document === 'undefined') return;
    const connection = currentWorldConnection();
    const treehouseConnected = connection.worldConnected && (connection.nodeType === 0 || connection.nodeType === 1);
    const ownTreehouse = connection.worldConnected && connection.nodeType === 0;
    const nodeConnected = connection.worldConnected && (connection.nodeType === 2 || connection.nodeType === 3);

    const enterTreehouse = document.getElementById('enter-treehouse-btn');
    if (enterTreehouse) {
        enterTreehouse.disabled = false;
        enterTreehouse.classList.toggle('future-update', !treehouseConnected);
        enterTreehouse.setAttribute('aria-disabled', treehouseConnected ? 'false' : 'true');
        enterTreehouse.textContent = connection.nodeType === 1 ? "Enter Friend's TreeHouse" : 'Enter TreeHouse';
    }
    const openBtn = document.getElementById('toggle-p2p-btn');
    if (openBtn) openBtn.style.display = ownTreehouse || !connection.worldConnected ? '' : 'none';
    const shareBtn = document.getElementById('share-th-link-btn');
    if (shareBtn && !nodeSettings.peerNetworkAllowed) shareBtn.style.display = 'none';

    const enterNode = document.getElementById('enter-node-btn');
    if (enterNode) enterNode.style.display = nodeConnected ? 'block' : 'none';
    if (!nodeConnected) {
        const editNode = document.getElementById('edit-node-btn');
        const nodeSettingsBtn = document.getElementById('node-settings-btn');
        if (editNode) editNode.style.display = 'none';
        if (nodeSettingsBtn) nodeSettingsBtn.style.display = 'none';
    }
}

async function treehouseStatusFor(entry, connection) {
    const { deriveWorldStatus, worldStatusLabel } = await import('../world/worldStatus.js');
    const { loadTreehouseLifecycle } = await import('../storage/treehouseStore.js');
    if (entry.kind === 'own') {
        const phase = loadTreehouseLifecycle().phase;
        const status = deriveWorldStatus({
            kind: 'treehouse',
            hostingOpen: Boolean(nodeSettings.peerNetworkAllowed),
            reachable: true,
            phase,
        });
        return { statusKey: status, label: worldStatusLabel(status) };
    }
    if (treehouseEntryConnected(entry, connection)) {
        return { statusKey: 'online', label: 'Online' };
    }
    if (entry.kind === 'friend') {
        return { statusKey: 'online', label: 'Online' };
    }
    return { statusKey: 'offline', label: 'Offline' };
}

async function friendLookup() {
    const principals = new Set();
    const usernames = new Map();
    try {
        const { online } = await import('../network/peermesh.js');
        for (const principal of online.friendPrincipals || []) principals.add(principal);
    } catch {
        // Friends may not be loaded yet.
    }
    try {
        const { getAdministratorActor } = await import('../nodes/nodeManager.js');
        const { lookupPersonLabel } = await import('../identity/principalLabel.js');
        const actor = await getAdministratorActor();
        const { Principal } = await import('@icp-sdk/core/principal');
        for (const principal of principals) {
            const label = await lookupPersonLabel(actor, Principal.fromText(principal));
            if (label.secondary) usernames.set(principal, label.primary);
        }
    } catch {
        // Username lookup is optional for TreeHouse rows.
    }
    return { principals, usernames };
}

/**
 * Render treehouse list.
 * @returns {Promise<*>}
 * Side effect: Touches the DOM.
 */
export async function renderTreehouseList() {
    const table = document.getElementById('treehouse-table');
    if (!table) return;
    const renderId = ++treehouseRenderId;

    const inviteId = invitePeerId();
    const friends = await friendLookup();
    let friendTreehouses = [];
    try {
        const { fetchFriendTreehouses } = await import('../treehouse/treehouseHostAd.js');
        friendTreehouses = await fetchFriendTreehouses();
    } catch {
        friendTreehouses = [];
    }
    const built = buildTreehouseEntries({
        invitePeerId: inviteId,
        inviteLabel: inviteId ? undefined : '',
        visited: loadVisitedTreehouses(),
        friends: friendTreehouses.map((row) => ({
            peerId: row.peerId,
            friend: row.friend,
            ownerPrincipal: row.friend,
            ownerUsername: friends.usernames.get(row.friend) || '',
            label: friends.usernames.get(row.friend)
                ? `${friends.usernames.get(row.friend)}'s TreeHouse`
                : '',
            open: row.open,
        })),
    });
    const entries = applyTreehouseFriendMeta(built, {
        friendPrincipals: friends.principals,
        friendUsernames: friends.usernames,
    });
    const connection = currentWorldConnection();
    const statuses = await Promise.all(entries.map((entry) => treehouseStatusFor(entry, connection)));
    const decorated = entries.map((entry, index) => ({
        ...entry,
        statusKey: statuses[index].statusKey,
        statusLabel: statuses[index].label,
        name: entry.label,
        owned: isOwnedTreehouse(entry),
    }));
    const filtered = applyListFilter(decorated, getListFilter('treehouse'), {
        nameOf: (entry) => entry.label,
        statusOf: (entry) => entry.statusKey,
        ownedOf: (entry) => entry.owned,
        searchOf: (entry) => [entry.label, entry.host, entry.peerId, entry.ownerUsername, entry.ownerPrincipal],
    });
    const focusIndex = filtered.findIndex((entry) => treehouseEntryConnected(entry, connection));
    const focusKey = focusIndex >= 0 ? filtered[focusIndex].id : '';
    const shouldFocus = Boolean(focusKey) && focusKey !== lastTreehouseFocus;
    lastTreehouseFocus = focusKey;
    const page = paginateList(filtered, treehousePage, { focusIndex: shouldFocus ? focusIndex : -1 });
    treehousePage = page.page;
    if (renderId !== treehouseRenderId) return;

    ensureTable(table, TREEHOUSE_COLUMNS);
    clearDataRows(table);

    page.items.forEach((entry) => {
        const tr = document.createElement('tr');
        tr.dataset.treehouseId = entry.id;
        const owned = entry.owned;
        if (owned) tr.classList.add(ownerRowClass(true));
        if (treehouseEntryConnected(entry, connection)) tr.classList.add('is-connected-row');

        const tdName = document.createElement('td');
        tdName.textContent = entry.label;
        if (owned) tdName.insertAdjacentHTML('beforeend', ` ${ownerBadgeHtml(true)}`);
        if (entry.invite) tdName.insertAdjacentHTML('beforeend', ' <span class="invite-pill">Invite</span>');
        if (entry.friend) tdName.insertAdjacentHTML('beforeend', ` ${friendBadgeHtml()}`);
        tr.appendChild(tdName);

        appendOwnerCell(tr, entry.host, false);

        const tdStatus = document.createElement('td');
        tdStatus.appendChild(statusBadge(entry.statusKey, entry.statusLabel));
        tr.appendChild(tdStatus);

        const tdConnect = document.createElement('td');
        tdConnect.className = 'row-actions';
        const connected = treehouseEntryConnected(entry, connection);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'connect-btn';
        button.textContent = connectButtonLabel(connected);
        button.addEventListener('click', async () => {
            const { toggleTreehouseConnection } = await import('../world/worldConnectionRuntime.js');
            await toggleTreehouseConnection(entry);
        });
        tdConnect.appendChild(button);
        if (entry.canForget) {
            const forget = document.createElement('button');
            forget.type = 'button';
            forget.className = 'forget-treehouse-btn';
            forget.textContent = 'Forget';
            forget.addEventListener('click', async () => {
                const confirmed = await showConfirmDialog({
                    title: 'Forget TreeHouse',
                    message: `Remove ${entry.label} from your visited TreeHouses? You can still reconnect later with an invite link.`,
                    confirmLabel: 'Forget',
                    cancelLabel: 'Keep',
                });
                if (!confirmed) return;
                if (treehouseEntryConnected(entry, currentWorldConnection())) {
                    const { disconnectActiveWorld } = await import('../world/worldConnectionRuntime.js');
                    await disconnectActiveWorld();
                }
                forgetVisitedTreehouse(entry.peerId);
                renderWorldLists();
            });
            tdConnect.appendChild(forget);
        }
        tr.appendChild(tdConnect);
        table.appendChild(tr);
    });

    const list = document.getElementById('treehouse-list');
    if (list) list.style.display = 'block';
    renderPager('treehouse-pagination', page, (nextPage) => {
        treehousePage = nextPage;
        renderTreehouseList();
    });
}

/**
 * Render node list.
 * @returns {Promise<object>}
 * Side effect: Touches the DOM.
 */
export async function renderNodeList() {
    const table = document.getElementById('node-table');
    if (!table) return;
    const renderId = ++nodeRenderId;

    const filter = getListFilter('nodes');
    const useServerPage = isBuiltinDirectoryActive() && !directoryFilterActive(filter);
    let nodes = Array.isArray(nodeSettings.availableNodes) ? nodeSettings.availableNodes : [];
    let serverPage = null;
    if (useServerPage) {
        try {
            const { fetchAccessibleCanistersPage } = await import('../nodes/nodeManager.js');
            serverPage = await fetchAccessibleCanistersPage((nodePage - 1) * DIRECTORY_PAGE_SIZE, DIRECTORY_PAGE_SIZE);
            if (renderId !== nodeRenderId) return;
            nodes = serverPage.items;
        } catch {
            nodes = Array.isArray(nodeSettings.availableNodes) ? nodeSettings.availableNodes : [];
            serverPage = null;
        }
    }
    const connection = currentWorldConnection();
    const userPrincipal = user.getUserPrincipal();
    const { knownNodeLifecycle, currentLifecycle } = await import('../world/worldRuntime.js');
    if (renderId !== nodeRenderId) return;

    const decorated = nodes.map((node) => {
        const owned = isOwnedNode(node, {
            userPrincipal,
            ownedIds: nodeSettings.userOwnedNodes || [],
        });
        const connected = connection.worldConnected
            && (connection.nodeType === 2 || connection.nodeType === 3)
            && connection.nodeId === node.canisterId;
        const known = knownNodeLifecycle(node.canisterId);
        const currentPhase = connected ? currentLifecycle().phase : known?.phase;
        const row = nodeDirectoryRow(node, {
            phase: currentPhase || known?.phase || 'live',
            reachable: true,
        });
        return {
            ...node,
            owned,
            connected,
            row,
            statusKey: row.statusKey,
            name: nodeHeading(node),
        };
    });
    const filtered = applyListFilter(decorated, filter, {
        nameOf: (entry) => entry.name,
        statusOf: (entry) => entry.statusKey,
        ownedOf: (entry) => entry.owned,
        searchOf: (entry) => [entry.name, entry.title, entry.canisterId, entry.username, entry.owner],
    });
    const focusIndex = filtered.findIndex((node) => node.connected);
    const focusKey = focusIndex >= 0 ? filtered[focusIndex].canisterId : '';
    const shouldFocus = Boolean(focusKey) && focusKey !== lastNodeFocus;
    lastNodeFocus = focusKey;
    const page = serverPage
        ? {
            items: filtered,
            page: Math.floor((serverPage.offset || 0) / DIRECTORY_PAGE_SIZE) + 1,
            pageCount: Math.max(1, Math.ceil((serverPage.total || filtered.length) / DIRECTORY_PAGE_SIZE) || 1),
            total: serverPage.total || filtered.length,
            pageSize: DIRECTORY_PAGE_SIZE,
            paginated: Boolean(serverPage.hasMore) || (serverPage.offset || 0) > 0 || (serverPage.total || 0) > DIRECTORY_PAGE_SIZE,
            hasPrevious: (serverPage.offset || 0) > 0,
            hasNext: Boolean(serverPage.hasMore),
            label: `Page ${Math.floor((serverPage.offset || 0) / DIRECTORY_PAGE_SIZE) + 1} of ${Math.max(1, Math.ceil((serverPage.total || filtered.length) / DIRECTORY_PAGE_SIZE) || 1)}`,
        }
        : paginateList(filtered, nodePage, { pageSize: DIRECTORY_PAGE_SIZE, focusIndex: shouldFocus ? focusIndex : -1 });
    nodePage = page.page;

    ensureTable(table, NODE_COLUMNS);
    clearDataRows(table);

    for (const node of page.items) {
        const tr = document.createElement('tr');
        tr.dataset.canisterId = node.canisterId;
        if (node.owned) tr.classList.add(ownerRowClass(true));
        if (node.connected) tr.classList.add('is-connected-row');

        const tdId = document.createElement('td');
        const heading = nodeHeading(node);
        tdId.textContent = heading;
        tdId.title = node.canisterId || heading;
        const subtext = nodePrincipalSubtext(node);
        if (subtext) {
            const small = document.createElement('div');
            small.className = 'principal-id';
            small.textContent = subtext;
            tdId.appendChild(small);
        } else if (heading === node.canisterId) {
            tdId.className = 'principal-id';
        }
        if (node.owned) tdId.insertAdjacentHTML('beforeend', ` ${ownerBadgeHtml(true)}`);
        tr.appendChild(tdId);

        const tdOwner = document.createElement('td');
        tdOwner.textContent = ownerLine(node);
        tr.appendChild(tdOwner);

        const tdCycles = document.createElement('td');
        tdCycles.textContent = node.row.cycles;
        tr.appendChild(tdCycles);

        const tdStatus = document.createElement('td');
        tdStatus.appendChild(statusBadge(node.row.statusKey, node.row.status));
        tr.appendChild(tdStatus);

        const tdConnect = document.createElement('td');
        tdConnect.className = 'row-actions';
        const connectNodeBtn = document.createElement('button');
        connectNodeBtn.type = 'button';
        connectNodeBtn.className = 'connect-btn';
        connectNodeBtn.textContent = connectButtonLabel(node.connected);
        connectNodeBtn.addEventListener('click', async () => {
            const { toggleNodeConnection } = await import('../world/worldConnectionRuntime.js');
            await toggleNodeConnection({ ...node, owned: node.owned });
        });
        tdConnect.appendChild(connectNodeBtn);
        tr.appendChild(tdConnect);
        table.appendChild(tr);
    }

    table.style.display = filtered.length > 0 ? 'block' : 'none';
    const list = document.getElementById('node-list');
    if (list) list.style.display = 'block';
    renderPager('node-pagination', page, (nextPage) => {
        nodePage = nextPage;
        renderNodeList();
    });
}

/**
 * Bind world list controls.
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function bindWorldListControls() {
    if (controlsBound || typeof document === 'undefined') return;
    controlsBound = true;
    const treehouseFilter = document.getElementById('treehouse-filter-btn');
    if (treehouseFilter) {
        treehouseFilter.addEventListener('click', async () => {
            const next = await showListFilterDialog('treehouse', { title: 'Filter TreeHouses' });
            if (!next) return;
            treehousePage = 1;
            renderTreehouseList();
        });
    }
    const nodeFilter = document.getElementById('node-filter-btn');
    if (nodeFilter) {
        nodeFilter.addEventListener('click', async () => {
            const next = await showListFilterDialog('nodes', { title: 'Filter Network Nodes' });
            if (!next) return;
            nodePage = 1;
            renderNodeList();
        });
    }
    refreshFilterButtons();
}

/**
 * Render world lists.
 * @returns {void}
 */
export function renderWorldLists() {
    bindWorldListControls();
    renderTreehouseList();
    renderNodeList();
    refreshWorldActionButtons();
}
