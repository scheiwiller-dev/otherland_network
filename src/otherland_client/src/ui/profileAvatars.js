/** Profile tab: manage custom avatars from the Library. */

import { listLibraryEntries } from '../library/store.js';
import {
    addCustomAvatar,
    loadCustomAvatars,
    removeCustomAvatar,
    saveCustomAvatars,
    setDefaultCustomAvatar,
} from '../avatars/customStore.js';

function setStatus(text, kind = '') {
    const el = document.getElementById('profile-avatar-status');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-error', kind === 'error');
}

async function fillLibrarySelect() {
    const select = document.getElementById('profile-avatar-library');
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

/**
 * Render profile avatars.
 * @returns {Promise<*>}
 * Side effect: Touches the DOM.
 */
export async function renderProfileAvatars() {
    const list = document.getElementById('profile-avatar-list');
    if (!list) return;
    await fillLibrarySelect();
    const state = loadCustomAvatars();
    list.innerHTML = '';
    if (!state.avatars.length) {
        const empty = document.createElement('p');
        empty.className = 'library-hint';
        empty.textContent = 'No custom avatars yet. Add a Library model to use it in worlds that allow custom avatars.';
        list.appendChild(empty);
        return;
    }
    for (const avatar of state.avatars) {
        const row = document.createElement('div');
        row.className = 'profile-avatar-row';
        const label = document.createElement('span');
        label.textContent = avatar.id === state.defaultId ? `${avatar.name} (default)` : avatar.name;
        const makeDefault = document.createElement('button');
        makeDefault.type = 'button';
        makeDefault.textContent = 'Make default';
        makeDefault.disabled = avatar.id === state.defaultId;
        makeDefault.addEventListener('click', () => {
            const next = setDefaultCustomAvatar(loadCustomAvatars(), avatar.id);
            if (next.ok) saveCustomAvatars(next.state);
            renderProfileAvatars();
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Remove';
        remove.addEventListener('click', () => {
            const next = removeCustomAvatar(loadCustomAvatars(), avatar.id);
            saveCustomAvatars(next.state);
            renderProfileAvatars();
        });
        row.appendChild(label);
        row.appendChild(makeDefault);
        row.appendChild(remove);
        list.appendChild(row);
    }
}

/**
 * Initialize profile avatars.
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function initProfileAvatars() {
    const addBtn = document.getElementById('profile-avatar-add');
    if (addBtn && addBtn.dataset.bound !== '1') {
        addBtn.dataset.bound = '1';
        addBtn.addEventListener('click', async () => {
            const select = document.getElementById('profile-avatar-library');
            const nameInput = document.getElementById('profile-avatar-name');
            const libraryId = select?.value;
            if (!libraryId) {
                setStatus('Add a model to your Library first.', 'error');
                return;
            }
            const entries = await listLibraryEntries();
            const entry = entries.find((item) => item.id === libraryId);
            const added = addCustomAvatar(loadCustomAvatars(), {
                id: libraryId,
                libraryId,
                name: nameInput?.value || entry?.name || 'Custom avatar',
            });
            if (!added.ok) {
                setStatus(added.error, 'error');
                return;
            }
            saveCustomAvatars(added.state);
            if (nameInput) nameInput.value = '';
            setStatus('Custom avatar saved.');
            await renderProfileAvatars();
        });
    }
    const profileBtn = document.getElementById('profile-btn');
    profileBtn?.addEventListener('click', () => {
        renderProfileAvatars().catch(() => {});
    });
    renderProfileAvatars().catch(() => {});
}
