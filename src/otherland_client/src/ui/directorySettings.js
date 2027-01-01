/** Settings and Nodes-tab controls for built-in and custom directories. */
import {
    addCustomDirectory,
    getActiveDirectory,
    listDirectories,
    onActiveDirectoryChange,
    removeCustomDirectory,
    restoreActiveDirectory,
    setActiveDirectory,
    updateCustomDirectory,
} from '../nodes/directory/directoryRegistry.js';
import {
    administratorOnlyFeatureMessage,
    createOpenDirectoryActor,
    fetchDirectoryInfo,
} from '../nodes/directory/openDirectory.js';
import { isCanisterId } from '../nodes/canisterId.js';
import { showConfirmDialog, showNoticeDialog } from './dialogs.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('ui/directorySettings');

function directoryLabel(directory) {
    return directory?.label || directory?.name || directory?.canisterId || 'Directory';
}

function setStatus(id, message) {
    const el = document.getElementById(id);
    if (el) el.textContent = message || '';
}

async function probeDirectory(canisterId, fallbackName) {
    const actor = await createOpenDirectoryActor(canisterId);
    return fetchDirectoryInfo(actor, fallbackName);
}

async function refreshNodeListing() {
    const { refreshNodeList } = await import('../nodes/nodeManager.js');
    await refreshNodeList();
}

function applyAdministratorFeatureGates() {
    const active = getActiveDirectory();
    const builtin = Boolean(active?.builtIn);
    const provisioning = builtin || Boolean(active?.capabilities?.provisioning);
    const note = document.getElementById('directory-feature-note');
    if (note) {
        note.textContent = provisioning
            ? ''
            : administratorOnlyFeatureMessage('Creating a node');
    }
    const createBtn = document.getElementById('request-new-canister');
    if (createBtn) {
        createBtn.classList.toggle('directory-limited', !provisioning);
        createBtn.title = provisioning ? '' : administratorOnlyFeatureMessage('Creating a node');
    }
    const adminNote = document.getElementById('admin-directory-note');
    if (adminNote) {
        adminNote.textContent = builtin
            ? ''
            : administratorOnlyFeatureMessage('Administrator management');
        adminNote.classList.toggle('hidden', builtin);
    }
}

function renderDirectoryRows(host, { compact = false } = {}) {
    if (!host) return;
    const active = getActiveDirectory();
    host.innerHTML = '';
    for (const directory of listDirectories()) {
        const row = document.createElement('div');
        row.className = 'directory-row';
        if (directory.canisterId && directory.canisterId === active.canisterId) {
            row.classList.add('is-active');
        } else if (directory.builtIn && active.builtIn) {
            row.classList.add('is-active');
        }

        const meta = document.createElement('div');
        meta.className = 'directory-meta';
        const title = document.createElement('strong');
        title.textContent = directoryLabel(directory);
        const detail = document.createElement('p');
        const idText = directory.canisterId || 'Not deployed';
        detail.textContent = compact
            ? idText
            : `${directory.description || (directory.builtIn ? 'Built-in Otherland directory' : 'Custom directory')} · ${idText}`;
        meta.append(title, detail);

        const actions = document.createElement('div');
        actions.className = 'directory-actions';
        const useBtn = document.createElement('button');
        useBtn.type = 'button';
        useBtn.textContent = row.classList.contains('is-active') ? 'Active' : 'Use';
        useBtn.disabled = row.classList.contains('is-active');
        useBtn.addEventListener('click', async () => {
            setActiveDirectory(directory.builtIn ? 'otherland' : directory.canisterId);
            await refreshNodeListing();
            renderDirectorySettings();
        });
        actions.appendChild(useBtn);

        if (!directory.builtIn && !compact) {
            const removeBtn = document.createElement('button');
            removeBtn.type = 'button';
            removeBtn.textContent = 'Remove';
            removeBtn.addEventListener('click', async () => {
                const confirmed = await showConfirmDialog({
                    title: 'Remove directory',
                    message: `Remove ${directoryLabel(directory)} from this browser? The built-in Otherland directory stays available.`,
                    confirmLabel: 'Remove',
                    danger: true,
                });
                if (!confirmed) return;
                const result = removeCustomDirectory(directory.canisterId);
                if (!result.ok) {
                    await showNoticeDialog({ title: 'Directory', message: result.error });
                    return;
                }
                await refreshNodeListing();
                renderDirectorySettings();
            });
            actions.appendChild(removeBtn);
        }

        row.append(meta, actions);
        host.appendChild(row);
    }
}

function fillSelector(select) {
    if (!select) return;
    const active = getActiveDirectory();
    select.innerHTML = '';
    for (const directory of listDirectories()) {
        const option = document.createElement('option');
        option.value = directory.builtIn ? 'otherland' : directory.canisterId;
        option.textContent = directoryLabel(directory);
        if ((directory.builtIn && active.builtIn) || directory.canisterId === active.canisterId) {
            option.selected = true;
        }
        select.appendChild(option);
    }
}

/**
 * Render directory settings.
 * @returns {void}
 * Side effect: Touches the DOM.
 */
export function renderDirectorySettings() {
    restoreActiveDirectory();
    renderDirectoryRows(document.getElementById('directory-list'));
    fillSelector(document.getElementById('nodes-directory-select'));
    applyAdministratorFeatureGates();
    const active = getActiveDirectory();
    setStatus(
        'directory-active-status',
        `Active directory: ${directoryLabel(active)}${active.canisterId ? ` (${active.canisterId})` : ''}`,
    );
    setStatus('nodes-directory-active', directoryLabel(active));
    setStatus('directory-add-status', '');
}

async function addDirectoryFromForm() {
    const idInput = document.getElementById('directory-canister-id');
    const labelInput = document.getElementById('directory-label');
    const canisterId = String(idInput?.value || '').trim();
    const label = String(labelInput?.value || '').trim();
    if (!isCanisterId(canisterId)) {
        await showNoticeDialog({
            title: 'Directory',
            message: 'Enter a valid ICP canister ID.',
        });
        return;
    }

    let info = {
        name: label,
        description: '',
        capabilities: undefined,
        standard: true,
    };
    let addStatus = '';
    try {
        info = await probeDirectory(canisterId, label);
        addStatus = info.standard
            ? `Reachable: ${info.name}`
            : 'Reachable, with a limited directory interface.';
    } catch (error) {
        log.warn('Custom directory was not reachable when added', error);
        addStatus = 'Saved. The directory did not answer yet.';
    }

    const result = addCustomDirectory({
        canisterId,
        label,
        name: info.name || label,
        description: info.description || '',
        capabilities: info.capabilities,
        standard: info.standard !== false,
    });
    if (!result.ok) {
        await showNoticeDialog({ title: 'Directory', message: result.error });
        return;
    }
    if (idInput) idInput.value = '';
    if (labelInput) labelInput.value = '';
    renderDirectorySettings();
    setStatus('directory-add-status', addStatus);
}

async function refreshActiveDirectoryInfo() {
    const active = getActiveDirectory();
    if (!active?.canisterId) return;
    try {
        const info = await probeDirectory(active.canisterId, active.label || active.name);
        if (!active.builtIn) {
            updateCustomDirectory(active.canisterId, {
                name: info.name || active.name,
                description: info.description || active.description,
                capabilities: info.capabilities,
                standard: info.standard !== false,
            });
        }
        renderDirectorySettings();
    } catch (error) {
        log.warn('Could not refresh directory info', error);
    }
}

/**
 * Initialize directory settings.
 * @returns {void}
 * Side effect: Touches the DOM.
 */
export function initDirectorySettings() {
    restoreActiveDirectory();
    renderDirectorySettings();
    onActiveDirectoryChange(() => {
        renderDirectorySettings();
        import('./appTopbar.js').then(({ refreshAppTopbar }) => refreshAppTopbar()).catch(() => {});
    });

    const addBtn = document.getElementById('directory-add-btn');
    if (addBtn && addBtn.dataset.bound !== '1') {
        addBtn.dataset.bound = '1';
        addBtn.addEventListener('click', () => {
            addDirectoryFromForm().catch((error) => {
                log.error('Failed to add directory', error);
            });
        });
    }

    const select = document.getElementById('nodes-directory-select');
    if (select && select.dataset.bound !== '1') {
        select.dataset.bound = '1';
        select.addEventListener('change', async () => {
            setActiveDirectory(select.value);
            await refreshNodeListing();
            renderDirectorySettings();
        });
    }

    refreshActiveDirectoryInfo().catch(() => {});
}

/**
 * Guard administrator feature.
 * @param {string} featureLabel
 * @returns {Promise<boolean>}
 */
export async function guardAdministratorFeature(featureLabel) {
    const active = getActiveDirectory();
    if (active?.builtIn || active?.capabilities?.provisioning) return true;
    await showNoticeDialog({
        title: featureLabel,
        message: administratorOnlyFeatureMessage(featureLabel),
    });
    return false;
}
