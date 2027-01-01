/** In-app Filter dialog shared by TreeHouse, Network Nodes, and Friends tables. */

import {
    defaultFilterFor,
    getListFilter,
    isDefaultListFilter,
    resetListFilter,
    setListFilter,
} from './lists/listFilters.js';

const MODAL_ID = 'list-filter-modal';

function currentDocument() {
    return typeof document === 'undefined' ? null : document;
}

function ensureModal(doc) {
    let modal = doc.getElementById(MODAL_ID);
    if (modal) return modal;
    if (typeof doc.createElement !== 'function') return null;

    modal = doc.createElement('div');
    modal.id = MODAL_ID;
    modal.className = 'hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');

    const card = doc.createElement('div');
    card.id = 'list-filter-card';

    const title = doc.createElement('h2');
    title.id = 'list-filter-title';
    title.textContent = 'Filter';

    const searchLabel = doc.createElement('label');
    searchLabel.textContent = 'Search';
    const search = doc.createElement('input');
    search.id = 'list-filter-search';
    search.type = 'search';
    search.placeholder = 'Name, owner, or id';
    search.dataset.defaultPlaceholder = 'Name, owner, or id';
    searchLabel.appendChild(search);

    const statusLabel = doc.createElement('label');
    statusLabel.textContent = 'Status';
    const status = doc.createElement('select');
    status.id = 'list-filter-status';
    statusLabel.appendChild(status);

    const sortLabel = doc.createElement('label');
    sortLabel.textContent = 'Sort';
    const sort = doc.createElement('select');
    sort.id = 'list-filter-sort';
    sortLabel.appendChild(sort);

    const ownedRow = doc.createElement('label');
    ownedRow.id = 'list-filter-owned-row';
    ownedRow.className = 'list-filter-owned';
    const owned = doc.createElement('input');
    owned.id = 'list-filter-owned';
    owned.type = 'checkbox';
    ownedRow.appendChild(owned);
    ownedRow.appendChild(doc.createTextNode(' Owned by me'));

    const actions = doc.createElement('div');
    actions.id = 'list-filter-actions';
    const reset = doc.createElement('button');
    reset.id = 'list-filter-reset';
    reset.type = 'button';
    reset.textContent = 'Reset';
    const cancel = doc.createElement('button');
    cancel.id = 'list-filter-cancel';
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    const apply = doc.createElement('button');
    apply.id = 'list-filter-apply';
    apply.type = 'button';
    apply.textContent = 'Apply';
    actions.append(reset, cancel, apply);

    card.append(title, searchLabel, statusLabel, sortLabel, ownedRow, actions);
    modal.appendChild(card);
    if (doc.body && typeof doc.body.appendChild === 'function') doc.body.appendChild(modal);
    return modal;
}

function fillSelect(select, options, value) {
    if (!select) return;
    select.innerHTML = '';
    for (const option of options) {
        const el = select.ownerDocument?.createElement?.('option') || document.createElement('option');
        el.value = option.id;
        el.textContent = option.label;
        if (option.id === value) el.selected = true;
        select.appendChild(el);
    }
}

function statusOptions(kind) {
    if (kind === 'friends') {
        return [
            { id: 'all', label: 'All' },
            { id: 'online', label: 'Online' },
            { id: 'away', label: 'Away' },
            { id: 'offline', label: 'Offline' },
        ];
    }
    return [
        { id: 'all', label: 'All' },
        { id: 'online', label: 'Online' },
        { id: 'maintenance', label: 'Maintenance' },
        { id: 'offline', label: 'Offline' },
    ];
}

function sortOptions(kind) {
    const options = [
        { id: 'status', label: 'Status (online first)' },
        { id: 'name-asc', label: 'Name (A–Z)' },
        { id: 'name-desc', label: 'Name (Z–A)' },
    ];
    if (kind !== 'friends') options.push({ id: 'owned', label: 'Owner first' });
    return options;
}

/**
 * Refresh filter buttons.
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function refreshFilterButtons() {
    if (typeof document === 'undefined') return;
    const buttons = [
        ['treehouse-filter-btn', 'treehouse'],
        ['node-filter-btn', 'nodes'],
        ['friends-filter-btn', 'friends'],
    ];
    for (const [id, kind] of buttons) {
        const button = document.getElementById(id);
        if (!button) continue;
        const active = !isDefaultListFilter(kind);
        button.classList.toggle('is-filter-active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
        button.textContent = active ? 'Filter •' : 'Filter';
    }
}

/**
 * Show list filter dialog.
 * @param {string} kind
 * @param {object} options Fields: title.
 * @returns {void}
 */
export function showListFilterDialog(kind, { title = 'Filter' } = {}) {
    const doc = currentDocument();
    if (!doc) return Promise.resolve(null);
    const modal = ensureModal(doc);
    if (!modal) return Promise.resolve(null);

    const current = getListFilter(kind);
    const titleEl = doc.getElementById('list-filter-title');
    const search = doc.getElementById('list-filter-search');
    const status = doc.getElementById('list-filter-status');
    const sort = doc.getElementById('list-filter-sort');
    const owned = doc.getElementById('list-filter-owned');
    const ownedRow = doc.getElementById('list-filter-owned-row');
    if (titleEl) titleEl.textContent = title;
    if (search) {
        search.value = current.query || '';
        search.placeholder = kind === 'friends' ? 'Name or principal' : 'Name, owner, or id';
    }
    fillSelect(status, statusOptions(kind), current.status);
    fillSelect(sort, sortOptions(kind), current.sort);
    if (owned) owned.checked = Boolean(current.ownedOnly);
    if (ownedRow) ownedRow.classList.toggle('hidden', kind === 'friends');

    return new Promise((resolve) => {
        const finish = (result) => {
            modal.classList.add('hidden');
            resolve(result);
        };
        const apply = doc.getElementById('list-filter-apply');
        const cancel = doc.getElementById('list-filter-cancel');
        const reset = doc.getElementById('list-filter-reset');
        const onApply = () => {
            const next = setListFilter(kind, {
                query: search?.value || '',
                status: status?.value || 'all',
                sort: sort?.value || 'status',
                ownedOnly: Boolean(owned?.checked) && kind !== 'friends',
            });
            refreshFilterButtons();
            finish(next);
        };
        const onCancel = () => finish(null);
        const onReset = () => {
            const defaults = resetListFilter(kind) || defaultFilterFor(kind);
            if (search) search.value = '';
            fillSelect(status, statusOptions(kind), defaults.status);
            fillSelect(sort, sortOptions(kind), defaults.sort);
            if (owned) owned.checked = false;
            refreshFilterButtons();
            finish(defaults);
        };
        const cleanup = () => {
            apply?.removeEventListener('click', onApply);
            cancel?.removeEventListener('click', onCancel);
            reset?.removeEventListener('click', onReset);
            doc.removeEventListener?.('keydown', onKeyDown);
        };
        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                cleanup();
                finish(null);
            }
        };
        const applyClick = () => {
            cleanup();
            onApply();
        };
        const cancelClick = () => {
            cleanup();
            onCancel();
        };
        const resetClick = () => {
            cleanup();
            onReset();
        };
        apply?.addEventListener('click', applyClick);
        cancel?.addEventListener('click', cancelClick);
        reset?.addEventListener('click', resetClick);
        doc.addEventListener?.('keydown', onKeyDown);
        modal.classList.remove('hidden');
        search?.focus?.();
    });
}
