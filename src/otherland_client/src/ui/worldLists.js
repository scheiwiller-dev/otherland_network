/** Render the TreeHouse and Network Nodes tables, owner highlights, and pagination. */
import { nodeSettings } from '../runtime/nodeState.js';
import { user } from '../runtime/userState.js';
import { nodeHeading, ownerLine } from '../nodeListLabel.js';
import { nodeDirectoryRow } from '../nodeDirectory.js';
import { paginateList } from '../listPagination.js';
import { isOwnedNode, isOwnedTreehouse, ownerBadgeHtml, ownerRowClass } from '../ownerHighlight.js';
import { buildTreehouseEntries, treehouseEntryConnected } from '../treehouseDirectory.js';
import { loadVisitedTreehouses, forgetVisitedTreehouse } from '../visitedTreehouses.js';
import { connectButtonLabel } from '../worldConnection.js';
import { currentWorldConnection } from '../worldConnectionRuntime.js';
import { showConfirmDialog } from './dialogs.js';

const TREEHOUSE_COLUMNS = ['TreeHouse', 'Host', 'Status', 'Connect'];
const NODE_COLUMNS = ['Node', 'Owner', 'Cycles', 'Status', 'Connect'];

let treehousePage = 1;
let nodePage = 1;
let lastTreehouseFocus = '';
let lastNodeFocus = '';
let treehouseRenderId = 0;
let nodeRenderId = 0;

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

async function treehouseStatusFor(entry) {
    const { deriveWorldStatus, worldStatusLabel } = await import('../worldStatus.js');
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
    return { statusKey: 'online', label: 'Online' };
}

export async function renderTreehouseList() {
    const table = document.getElementById('treehouse-table');
    if (!table) return;
    const renderId = ++treehouseRenderId;

    const inviteId = invitePeerId();
    const entries = buildTreehouseEntries({
        invitePeerId: inviteId,
        inviteLabel: inviteId ? undefined : '',
        visited: loadVisitedTreehouses(),
    });
    const connection = currentWorldConnection();
    const focusIndex = entries.findIndex((entry) => treehouseEntryConnected(entry, connection));
    const focusKey = focusIndex >= 0 ? entries[focusIndex].id : '';
    const shouldFocus = Boolean(focusKey) && focusKey !== lastTreehouseFocus;
    lastTreehouseFocus = focusKey;
    const page = paginateList(entries, treehousePage, { focusIndex: shouldFocus ? focusIndex : -1 });
    treehousePage = page.page;
    const statuses = await Promise.all(page.items.map((entry) => treehouseStatusFor(entry)));
    if (renderId !== treehouseRenderId) return;

    ensureTable(table, TREEHOUSE_COLUMNS);
    clearDataRows(table);

    page.items.forEach((entry, index) => {
        const tr = document.createElement('tr');
        tr.dataset.treehouseId = entry.id;
        const owned = isOwnedTreehouse(entry);
        if (owned) tr.classList.add(ownerRowClass(true));
        if (treehouseEntryConnected(entry, connection)) tr.classList.add('is-connected-row');

        const tdName = document.createElement('td');
        tdName.textContent = entry.label;
        if (owned) tdName.insertAdjacentHTML('beforeend', ` ${ownerBadgeHtml(true)}`);
        if (entry.invite) tdName.insertAdjacentHTML('beforeend', ' <span class="invite-pill">Invite</span>');
        tr.appendChild(tdName);

        appendOwnerCell(tr, entry.host, false);

        const status = statuses[index];
        const tdStatus = document.createElement('td');
        tdStatus.appendChild(statusBadge(status.statusKey, status.label));
        tr.appendChild(tdStatus);

        const tdConnect = document.createElement('td');
        tdConnect.className = 'row-actions';
        const connected = treehouseEntryConnected(entry, connection);
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = connectButtonLabel(connected);
        button.addEventListener('click', async () => {
            const { toggleTreehouseConnection } = await import('../worldConnectionRuntime.js');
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
                    const { disconnectActiveWorld } = await import('../worldConnectionRuntime.js');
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

export async function renderNodeList() {
    const table = document.getElementById('node-table');
    if (!table) return;
    const renderId = ++nodeRenderId;

    const nodes = Array.isArray(nodeSettings.availableNodes) ? nodeSettings.availableNodes : [];
    const connection = currentWorldConnection();
    const userPrincipal = user.getUserPrincipal();
    const focusIndex = nodes.findIndex((node) => (
        connection.worldConnected
        && (connection.nodeType === 2 || connection.nodeType === 3)
        && node.canisterId === connection.nodeId
    ));
    const focusKey = focusIndex >= 0 ? nodes[focusIndex].canisterId : '';
    const shouldFocus = Boolean(focusKey) && focusKey !== lastNodeFocus;
    lastNodeFocus = focusKey;
    const page = paginateList(nodes, nodePage, { focusIndex: shouldFocus ? focusIndex : -1 });
    nodePage = page.page;

    const { knownNodeLifecycle, currentLifecycle } = await import('../worldRuntime.js');
    if (renderId !== nodeRenderId) return;

    ensureTable(table, NODE_COLUMNS);
    clearDataRows(table);

    for (const node of page.items) {
        const tr = document.createElement('tr');
        tr.dataset.canisterId = node.canisterId;
        const owned = isOwnedNode(node, {
            userPrincipal,
            ownedIds: nodeSettings.userOwnedNodes || [],
        });
        if (owned) tr.classList.add(ownerRowClass(true));
        const connected = connection.worldConnected
            && (connection.nodeType === 2 || connection.nodeType === 3)
            && connection.nodeId === node.canisterId;
        if (connected) tr.classList.add('is-connected-row');

        const tdId = document.createElement('td');
        const heading = nodeHeading(node);
        tdId.textContent = heading;
        if (heading === node.canisterId) tdId.className = 'principal-id';
        if (owned) tdId.insertAdjacentHTML('beforeend', ` ${ownerBadgeHtml(true)}`);
        tr.appendChild(tdId);

        const tdOwner = document.createElement('td');
        tdOwner.textContent = ownerLine(node);
        tr.appendChild(tdOwner);

        const known = knownNodeLifecycle(node.canisterId);
        const currentPhase = connected ? currentLifecycle().phase : known?.phase;
        const row = nodeDirectoryRow(node, {
            phase: currentPhase || known?.phase || 'live',
            reachable: node.cycles !== null,
        });

        const tdCycles = document.createElement('td');
        tdCycles.textContent = row.cycles;
        tr.appendChild(tdCycles);

        const tdStatus = document.createElement('td');
        tdStatus.appendChild(statusBadge(row.statusKey, row.status));
        tr.appendChild(tdStatus);

        const tdConnect = document.createElement('td');
        const connectNodeBtn = document.createElement('button');
        connectNodeBtn.type = 'button';
        connectNodeBtn.textContent = connectButtonLabel(connected);
        connectNodeBtn.addEventListener('click', async () => {
            const { toggleNodeConnection } = await import('../worldConnectionRuntime.js');
            await toggleNodeConnection({ ...node, owned });
        });
        tdConnect.appendChild(connectNodeBtn);
        tr.appendChild(tdConnect);
        table.appendChild(tr);
    }

    table.style.display = nodes.length > 0 ? 'block' : 'none';
    const list = document.getElementById('node-list');
    if (list) list.style.display = 'block';
    renderPager('node-pagination', page, (nextPage) => {
        nodePage = nextPage;
        renderNodeList();
    });
}

export function renderWorldLists() {
    renderTreehouseList();
    renderNodeList();
    refreshWorldActionButtons();
}
