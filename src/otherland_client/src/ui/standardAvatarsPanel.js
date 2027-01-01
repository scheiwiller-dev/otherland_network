/** World Editor panel for the curated standard avatar list. */

import { listLibraryEntries } from '../library/store.js';
import { avatarSession } from '../avatars/session.js';
import { loadWorldAvatarConfig } from '../avatars/persist.js';
import {
    addWorldStandardAvatarFromLibrary,
    removeWorldStandardAvatar,
    renameWorldStandardAvatar,
} from '../avatars/worldEditor.js';
import { nodeSettings } from '../runtime/nodeState.js';

function canEditWorldAvatars() {
    return nodeSettings.nodeType === 0
        || nodeSettings.nodeType === 2
        || (nodeSettings.nodeType === 3 && nodeSettings.canBuild);
}

function setStatus(id, text, kind = '') {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-error', kind === 'error');
}

async function fillLibrarySelect(selectId) {
    const select = document.getElementById(selectId);
    if (!select) return;
    const previous = select.value;
    select.innerHTML = '';
    const entries = await listLibraryEntries();
    if (!entries.length) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = 'No Library models yet';
        select.appendChild(option);
        return;
    }
    for (const entry of entries) {
        const option = document.createElement('option');
        option.value = entry.id;
        option.textContent = entry.name || entry.filename || entry.id;
        select.appendChild(option);
    }
    if (previous) select.value = previous;
}

async function refreshSessionList() {
    const config = await loadWorldAvatarConfig({
        nodeType: nodeSettings.nodeType,
        getActor: async () => {
            const { getUserNodeActor } = await import('../nodes/nodeManager.js');
            return getUserNodeActor();
        },
    });
    avatarSession.setWorldConfig(config);
    return config.standardAvatars;
}

/**
 * Render standard avatar list.
 * @param {string} listId
 * @returns {Promise<*>}
 * Side effect: Touches the DOM.
 */
export async function renderStandardAvatarList(listId) {
    const list = document.getElementById(listId);
    if (!list) return;
    const avatars = avatarSession.standardAvatars.length
        ? avatarSession.standardAvatars
        : await refreshSessionList();
    list.innerHTML = '';
    if (!avatars.length) {
        const empty = document.createElement('p');
        empty.className = 'library-hint';
        empty.textContent = 'No standard avatars yet. Visitors can use custom avatars or Viewer-only until you add some.';
        list.appendChild(empty);
        return;
    }
    for (const avatar of avatars) {
        const row = document.createElement('div');
        row.className = 'standard-avatar-row';
        const name = document.createElement('input');
        name.type = 'text';
        name.maxLength = 48;
        name.value = avatar.name;
        name.addEventListener('change', async () => {
            await renameWorldStandardAvatar(avatar.id, name.value);
            await renderStandardAvatarList(listId);
        });
        const preview = document.createElement('span');
        preview.className = 'standard-avatar-preview';
        preview.textContent = avatar.libraryId ? 'Library model' : 'World avatar';
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Remove';
        remove.addEventListener('click', async () => {
            await removeWorldStandardAvatar(avatar.id);
            await renderStandardAvatarList(listId);
        });
        row.appendChild(preview);
        row.appendChild(name);
        row.appendChild(remove);
        list.appendChild(row);
    }
}

function bindPanel({ selectId, nameId, addId, listId, statusId }) {
    const addBtn = document.getElementById(addId);
    if (!addBtn || addBtn.dataset.bound === '1') return;
    addBtn.dataset.bound = '1';
    addBtn.addEventListener('click', async () => {
        if (!canEditWorldAvatars()) {
            setStatus(statusId, 'Only builders and owners can edit standard avatars.', 'error');
            return;
        }
        const libraryId = document.getElementById(selectId)?.value;
        const name = document.getElementById(nameId)?.value || '';
        const result = await addWorldStandardAvatarFromLibrary(libraryId, name);
        if (!result.ok) {
            setStatus(statusId, result.error || 'Could not add that avatar.', 'error');
            return;
        }
        setStatus(statusId, 'Standard avatar added.');
        await renderStandardAvatarList(listId);
    });
}

/**
 * Initialize standard avatars panel.
 * @returns {Promise<void>}
 */
export async function initStandardAvatarsPanel() {
    bindPanel({
        selectId: 'world-standard-avatar-library',
        nameId: 'world-standard-avatar-name',
        addId: 'world-standard-avatar-add',
        listId: 'world-standard-avatar-list',
        statusId: 'world-standard-avatar-status',
    });
    bindPanel({
        selectId: 'scene-editor-standard-avatar-library',
        nameId: 'scene-editor-standard-avatar-name',
        addId: 'scene-editor-standard-avatar-add',
        listId: 'scene-editor-standard-avatar-list',
        statusId: 'scene-editor-standard-avatar-status',
    });
    bindPanel({
        selectId: 'treehouse-standard-avatar-library',
        nameId: 'treehouse-standard-avatar-name',
        addId: 'treehouse-standard-avatar-add',
        listId: 'treehouse-standard-avatar-list',
        statusId: 'treehouse-standard-avatar-status',
    });
    bindPanel({
        selectId: 'node-standard-avatar-library',
        nameId: 'node-standard-avatar-name',
        addId: 'node-standard-avatar-add',
        listId: 'node-standard-avatar-list',
        statusId: 'node-standard-avatar-status',
    });
    await fillLibrarySelect('world-standard-avatar-library');
    await fillLibrarySelect('scene-editor-standard-avatar-library');
    await fillLibrarySelect('treehouse-standard-avatar-library');
    await fillLibrarySelect('node-standard-avatar-library');
    await refreshSessionList();
    await renderStandardAvatarList('world-standard-avatar-list');
    await renderStandardAvatarList('scene-editor-standard-avatar-list');
    await renderStandardAvatarList('treehouse-standard-avatar-list');
    await renderStandardAvatarList('node-standard-avatar-list');
}
