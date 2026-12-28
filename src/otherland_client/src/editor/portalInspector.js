/**
 * Portal Door inspector: same-world links, cross-node exits, and host-object conversion.
 * Linking mutates the live PortalManager definition list; persist goes through portalRuntime.
 */
import { portalRuntime } from '../runtime/portals.js';
import { showConfirmDialog } from '../ui/dialogs.js';
import { setEditorRightTab } from './chrome.js';
import {
    EXIT_PORTAL_DEFAULT,
    EXIT_PORTAL_MANUAL,
    applyCrossNodeLink,
    applySameWorldLink,
    findHostedPortal,
    otherWorldPortals,
    portalOptionLabel,
    removePortalDefinitions,
} from '../portals/linking.js';
import { queryDestinationPortals } from '../portals/destinationQuery.js';

const noop = () => {};
let host = {
    selectedPortalId: null,
    selectedKhetId: null,
    selectedMesh: null,
    applyingHistory: false,
    pushHistory: noop,
    updateHistoryButtons: noop,
    selectPortal: noop,
    clearSelection: noop,
    refreshHud: noop,
    refreshEditorChrome: noop,
};

export function configurePortalInspector(nextHost) {
    host = nextHost;
}

function setPortalInspectorRowVisible(id, visible) {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.display = visible ? '' : 'none';
}

function fillSelectOptions(select, options, selectedValue) {
    if (!select) return;
    const current = selectedValue ?? select.value;
    select.replaceChildren();
    for (const option of options) {
        const el = document.createElement('option');
        el.value = option.value;
        el.textContent = option.label;
        select.appendChild(el);
    }
    const hasCurrent = options.some((option) => option.value === current);
    select.value = hasCurrent ? current : (options[0]?.value ?? '');
}

export function applyPortalDefinitionsToManager(manager, definitions) {
    if (!manager) return;
    const next = new Map((definitions || []).map((item) => [item.id, item]));
    for (const id of [...manager.portals.keys()]) {
        if (!next.has(id)) manager.removePortal(id, { persist: false });
    }
    for (const def of next.values()) {
        const existing = manager.getPortal(def.id);
        if (existing) existing.setDefinition(def);
        else manager.addPortal(def, { persist: false });
    }
}

function snapshotPortalDefinitions(manager) {
    return (manager?.definitions?.() || []).map((item) => ({ ...item }));
}

export function inspectorPortal() {
    if (host.selectedPortalId) return portalRuntime.manager?.getPortal(host.selectedPortalId) || null;
    const hosted = findHostedPortal(portalRuntime.manager?.definitions?.() || [], host.selectedKhetId);
    return hosted ? portalRuntime.manager?.getPortal(hosted.id) || null : null;
}

function fillLinkedPortalSelect(portal) {
    const select = document.getElementById('scene-editor-portal-linked');
    const def = portal?.definition || portal;
    const options = [
        { value: '', label: '(None)' },
        ...otherWorldPortals(portalRuntime.manager?.definitions?.() || [], def?.id).map((item) => ({
            value: item.id,
            label: portalOptionLabel(item),
        })),
    ];
    fillSelectOptions(select, options, def?.linkedPortalId || '');
}

async function fillExitPortalSelect(portal) {
    const select = document.getElementById('scene-editor-portal-exit');
    const manualRow = document.getElementById('scene-editor-portal-exit-manual-row');
    const status = document.getElementById('scene-editor-portal-exit-status');
    const def = portal?.definition || portal;
    const targetNodeId = document.getElementById('scene-editor-portal-node')?.value || def?.targetNodeId || '';
    const selected = def?.targetPortalId || EXIT_PORTAL_DEFAULT;
    const baseOptions = [
        { value: EXIT_PORTAL_DEFAULT, label: 'Default spawn' },
        { value: EXIT_PORTAL_MANUAL, label: 'Enter portal id…' },
    ];
    if (!targetNodeId) {
        fillSelectOptions(select, baseOptions, selected && selected !== EXIT_PORTAL_MANUAL ? EXIT_PORTAL_MANUAL : selected);
        if (manualRow) manualRow.style.display = selected ? '' : 'none';
        const manual = document.getElementById('scene-editor-portal-exit-manual');
        if (manual && selected) manual.value = selected;
        if (status) {
            status.hidden = false;
            status.textContent = 'Set a destination node to list its portals.';
        }
        return;
    }

    const { nodeSettings } = await import('../runtime/nodeState.js');
    const { online } = await import('../network/peermesh.js');
    const { loadTreehousePortals } = await import('../storage/treehouseStore.js');
    const { queryUserNodePortals } = await import('../nodes/nodeManager.js');
    const result = await queryDestinationPortals(targetNodeId, {
        currentNodeId: nodeSettings.nodeId,
        currentPortals: portalRuntime.manager?.definitions?.() || [],
        peerPortals: online.portals || [],
        loadLocalTreehouse: () => loadTreehousePortals(),
        getActorForNode: async (canisterId) => ({
            getPortals: async () => queryUserNodePortals(canisterId),
        }),
    });

    const remoteOptions = (result.portals || []).map((item) => ({
        value: item.id,
        label: portalOptionLabel(item),
    }));
    const known = new Set(remoteOptions.map((item) => item.value));
    const options = [...baseOptions.slice(0, 1), ...remoteOptions, baseOptions[1]];
    let nextValue = selected || EXIT_PORTAL_DEFAULT;
    if (selected && !known.has(selected)) nextValue = EXIT_PORTAL_MANUAL;
    fillSelectOptions(select, options, nextValue);
    const manual = document.getElementById('scene-editor-portal-exit-manual');
    if (manual) manual.value = selected && !known.has(selected) ? selected : (manual.value || '');
    if (manualRow) manualRow.style.display = nextValue === EXIT_PORTAL_MANUAL || !result.ok ? '' : 'none';
    if (status) {
        if (result.ok && remoteOptions.length === 0) {
            status.hidden = false;
            status.textContent = 'No exit portals listed (the target node may have none or require read access).';
        } else {
            status.hidden = Boolean(result.ok);
            status.textContent = result.ok
                ? ''
                : (result.error || 'Destination portals could not be listed. Enter a portal id if you know it.');
        }
    }
}

export function writePortalInspector(portal, { khetId = null } = {}) {
    const panel = document.getElementById('scene-editor-portal-inspector');
    if (!panel) return;
    const hosted = khetId ? findHostedPortal(portalRuntime.manager?.definitions?.() || [], khetId) : null;
    const activePortal = portal || (hosted ? portalRuntime.manager?.getPortal(hosted.id) : null);
    const propertiesTab = document.querySelector('#scene-editor-right-tabs [data-right-tab="properties"]');
    const transformTab = document.querySelector('#scene-editor-right-tabs [data-right-tab="transform"]');
    const tabOk = !propertiesTab
        || propertiesTab.classList.contains('is-active')
        || transformTab?.classList.contains('is-active');
    const show = Boolean(activePortal || khetId) && tabOk;
    panel.classList.toggle('hidden', !show);
    panel.style.display = show ? 'grid' : 'none';
    const fromObject = document.getElementById('scene-editor-portal-from-object');
    const removeBtn = document.getElementById('scene-editor-portal-remove');
    if (fromObject) {
        fromObject.style.display = khetId ? 'inline-flex' : 'none';
        fromObject.textContent = activePortal && khetId ? 'Edit Portal Door' : 'Use as Portal Door';
    }
    if (removeBtn) {
        removeBtn.style.display = activePortal ? 'inline-flex' : 'none';
        removeBtn.textContent = khetId || activePortal?.definition?.hostKhetId ? 'Remove Portal Door' : 'Remove Portal';
    }
    panel.querySelectorAll('label, #scene-editor-portal-directory, .scene-panel-title').forEach((el) => {
        if (el.id === 'scene-editor-portal-from-object') return;
        el.style.display = activePortal ? '' : 'none';
    });
    if (!show || !activePortal) return;
    const def = activePortal.definition || activePortal;
    const set = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.value = value;
    };
    const uiLink = document.getElementById('scene-editor-portal-link')?.value;
    const mode = def.linkedPortalId
        ? 'same-world'
        : (uiLink === 'same-world' && !def.targetNodeId ? 'same-world' : 'cross-node');
    set('scene-editor-portal-link', mode);
    set('scene-editor-portal-mode', def.destinationMode || 'fixed');
    set('scene-editor-portal-node', def.targetNodeId || '');
    set('scene-editor-portal-label', def.destinationLabel || '');
    set('scene-editor-portal-open', def.openRange);
    set('scene-editor-portal-close', def.closeRange);
    set('scene-editor-portal-window-width', def.windowWidth ?? def.width ?? 1.2);
    set('scene-editor-portal-window-height', def.windowHeight ?? def.height ?? 2.2);
    set('scene-editor-portal-window-x', def.windowOffset?.[0] ?? 0);
    set('scene-editor-portal-window-y', def.windowOffset?.[1] ?? 0);
    set('scene-editor-portal-window-z', def.windowOffset?.[2] ?? 0);
    setPortalInspectorRowVisible('scene-editor-portal-linked-row', mode === 'same-world');
    setPortalInspectorRowVisible('scene-editor-portal-exit-row', mode === 'cross-node');
    setPortalInspectorRowVisible('scene-editor-portal-exit-manual-row', false);
    const nodeLabel = document.getElementById('scene-editor-portal-node')?.closest('label');
    if (nodeLabel) nodeLabel.style.display = mode === 'cross-node' ? '' : 'none';
    if (mode === 'same-world') fillLinkedPortalSelect(activePortal);
    else fillExitPortalSelect(activePortal);
}

export async function applyPortalInspector({ preview = false } = {}) {
    const manager = portalRuntime.manager;
    const portal = inspectorPortal();
    if (!portal) return;
    const beforeList = snapshotPortalDefinitions(manager);
    const before = { ...portal.definition };
    const read = (id) => document.getElementById(id)?.value;
    const link = read('scene-editor-portal-link');
    portal.setDefinition({
        destinationMode: read('scene-editor-portal-mode') || 'fixed',
        destinationLabel: read('scene-editor-portal-label') || 'Destination',
        openRange: Number(read('scene-editor-portal-open')) || 8,
        closeRange: Number(read('scene-editor-portal-close')) || 10,
        windowWidth: Number(read('scene-editor-portal-window-width')) || 1.2,
        windowHeight: Number(read('scene-editor-portal-window-height')) || 2.2,
        width: Number(read('scene-editor-portal-window-width')) || 1.2,
        height: Number(read('scene-editor-portal-window-height')) || 2.2,
        windowOffset: [
            Number(read('scene-editor-portal-window-x')) || 0,
            Number(read('scene-editor-portal-window-y')) || 0,
            Number(read('scene-editor-portal-window-z')) || 0,
        ],
    });
    if (link === 'same-world') {
        const partnerId = read('scene-editor-portal-linked') || null;
        applyPortalDefinitionsToManager(manager, applySameWorldLink(manager.definitions(), portal.id, partnerId));
    } else {
        const exitSelect = read('scene-editor-portal-exit');
        const manualId = (read('scene-editor-portal-exit-manual') || '').trim();
        const targetPortalId = exitSelect === EXIT_PORTAL_MANUAL ? (manualId || null) : (exitSelect || null);
        applyPortalDefinitionsToManager(manager, applyCrossNodeLink(manager.definitions(), portal.id, {
            targetNodeId: read('scene-editor-portal-node') || null,
            targetPortalId,
        }));
    }
    const afterPortal = manager.getPortal(portal.id);
    const after = { ...(afterPortal?.definition || portal.definition) };
    if (preview) return;
    if (!host.applyingHistory) {
        const afterList = snapshotPortalDefinitions(manager);
        const commands = [];
        const beforeById = new Map(beforeList.map((item) => [item.id, item]));
        for (const item of afterList) {
            const prev = beforeById.get(item.id);
            if (!prev) continue;
            if (JSON.stringify(prev) !== JSON.stringify(item)) {
                commands.push({ type: 'portal', portalId: item.id, before: prev, after: item });
            }
        }
        if (commands.length === 1) host.pushHistory(commands[0]);
        else if (commands.length > 1) host.pushHistory({ type: 'group', label: 'Update portals', commands });
        else host.pushHistory({ type: 'portal', portalId: portal.id, before, after });
        host.updateHistoryButtons();
    }
    writePortalInspector(afterPortal || portal, { khetId: host.selectedKhetId });
    host.refreshEditorChrome();
    await portalRuntime.commitPortals();
}

export async function configureSelectedAsPortal() {
    if (!host.selectedKhetId || !host.selectedMesh) return;
    await portalRuntime.ensureModules();
    const manager = portalRuntime.ensure();
    const existing = findHostedPortal(manager.definitions(), host.selectedKhetId);
    if (existing) {
        const hosted = manager.getPortal(existing.id);
        if (hosted?.group) host.selectPortal(hosted.group);
        setEditorRightTab('properties');
        writePortalInspector(hosted, { khetId: host.selectedKhetId });
        return;
    }
    const mesh = host.selectedMesh;
    const portal = manager.addPortal({
        mode: 'door',
        destinationMode: 'fixed',
        hostKhetId: host.selectedKhetId,
        position: [mesh.position.x, mesh.position.y, mesh.position.z],
        rotation: [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z],
        windowWidth: 1.2,
        windowHeight: 2.2,
        width: 1.2,
        height: 2.2,
        destinationLabel: 'Portal Door',
    });
    manager.setEditorPreview(true);
    await portalRuntime.commitPortals();
    host.selectPortal(portal.group);
}

export async function removeSelectedPortal() {
    const portalId = host.selectedPortalId
        || findHostedPortal(portalRuntime.manager?.definitions?.() || [], host.selectedKhetId)?.id;
    if (!portalId) return;
    const confirmed = await showConfirmDialog({
        title: 'Remove portal',
        message: 'Remove this portal door from the world?',
        confirmLabel: 'Remove',
        danger: true,
    });
    if (!confirmed) return;
    const manager = portalRuntime.manager;
    applyPortalDefinitionsToManager(manager, removePortalDefinitions(manager?.definitions?.() || [], portalId));
    if (host.selectedPortalId === portalId && !host.selectedKhetId) host.clearSelection();
    else {
        host.selectedPortalId = null;
        host.refreshHud();
        host.refreshEditorChrome();
    }
    await portalRuntime.commitPortals();
}

export function bindPortalInspector() {
    for (const id of [
        'scene-editor-portal-link',
        'scene-editor-portal-mode',
        'scene-editor-portal-node',
        'scene-editor-portal-linked',
        'scene-editor-portal-exit',
        'scene-editor-portal-exit-manual',
        'scene-editor-portal-label',
        'scene-editor-portal-open',
        'scene-editor-portal-close',
        'scene-editor-portal-window-width',
        'scene-editor-portal-window-height',
        'scene-editor-portal-window-x',
        'scene-editor-portal-window-y',
        'scene-editor-portal-window-z',
    ]) {
        const el = document.getElementById(id);
        if (!el || el.dataset.bound === '1') continue;
        el.dataset.bound = '1';
        el.addEventListener('change', () => { applyPortalInspector(); });
        if (id.includes('window')) el.addEventListener('input', () => { applyPortalInspector({ preview: true }); });
    }
    const fromObject = document.getElementById('scene-editor-portal-from-object');
    if (fromObject && fromObject.dataset.bound !== '1') {
        fromObject.dataset.bound = '1';
        fromObject.addEventListener('click', () => { configureSelectedAsPortal(); });
    }
    const removeBtn = document.getElementById('scene-editor-portal-remove');
    if (removeBtn && removeBtn.dataset.bound !== '1') {
        removeBtn.dataset.bound = '1';
        removeBtn.addEventListener('click', () => { removeSelectedPortal(); });
    }
    const directory = document.getElementById('scene-editor-portal-directory');
    if (directory && directory.dataset.bound !== '1') {
        directory.dataset.bound = '1';
        directory.addEventListener('click', async () => {
            if (!inspectorPortal()) return;
            const { openPortalDialer } = await import('../portals/dialer.js');
            const entry = await openPortalDialer({ title: 'World Directory' });
            if (!entry) return;
            const node = document.getElementById('scene-editor-portal-node');
            const label = document.getElementById('scene-editor-portal-label');
            const link = document.getElementById('scene-editor-portal-link');
            if (node) node.value = entry.id;
            if (label) label.value = entry.name || entry.id;
            if (link) link.value = 'cross-node';
            applyPortalInspector();
        });
    }
}
