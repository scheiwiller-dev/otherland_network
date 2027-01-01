/**
 * Starter Kit section of the Library tab.
 * Preview reuses library/preview.js. Placement stays on libraryPlace.js.
 */
import {
    LIBRARY_MESSAGES,
    buildFileEntry,
    createLibraryId,
    looksLikeGlb,
    sanitizeTags,
    storageFailureMessage,
} from '../library/model.js';
import { saveLibraryEntry } from '../library/store.js';
import {
    STARTER_ALL_CATEGORIES,
    STARTER_CATEGORIES,
    filterStarterItems,
    getStarterItem,
    starterCategoryLabel,
} from '../library/starter/catalog.js';
import { getStarterGlb } from '../library/starter/export.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('ui/libraryStarter');

let wired = false;
let preview = null;
let previewPromise = null;
let selectedId = null;
let previewToken = 0;
let searchQuery = '';
let categoryFilter = STARTER_ALL_CATEGORIES;
let sectionActive = false;
let libraryTabActive = false;

function setMessage(id, text, kind) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-error', kind === 'error');
    el.classList.toggle('is-ok', kind === 'ok');
}

function ensurePreview() {
    if (!previewPromise) {
        previewPromise = (async () => {
            const canvas = document.getElementById('library-starter-preview-canvas');
            if (!canvas) throw new Error('Preview canvas is missing.');
            const { createLibraryPreview } = await import('../library/preview.js');
            preview = createLibraryPreview(canvas);
            return preview;
        })();
        previewPromise.catch(() => {
            previewPromise = null;
        });
    }
    return previewPromise;
}

function renderCategoryPills() {
    const root = document.getElementById('library-starter-categories');
    if (!root) return;
    root.replaceChildren();
    for (const category of STARTER_CATEGORIES) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'library-starter-pill';
        button.dataset.category = category.id;
        button.textContent = category.label;
        button.classList.toggle('is-active', category.id === categoryFilter);
        button.addEventListener('click', () => {
            categoryFilter = category.id;
            renderCategoryPills();
            renderStarterList();
        });
        root.appendChild(button);
    }
}

function showDetail(item) {
    const actions = document.getElementById('library-starter-actions');
    const meta = document.getElementById('library-starter-meta');
    if (actions) actions.classList.remove('hidden');
    if (meta) {
        meta.textContent = `${item.dimensions} · ${starterCategoryLabel(item.category)} · collider ${item.colliderMode}`;
    }
}

function hideDetail() {
    const actions = document.getElementById('library-starter-actions');
    if (actions) actions.classList.add('hidden');
    const meta = document.getElementById('library-starter-meta');
    if (meta) meta.textContent = '';
}

function markSelected() {
    const rows = document.querySelectorAll('#library-starter-tbody tr');
    rows.forEach((row) => {
        row.classList.toggle('is-selected', row.dataset.id === selectedId);
    });
}

export function renderStarterList() {
    const visible = filterStarterItems(undefined, { query: searchQuery, category: categoryFilter });
    const empty = document.getElementById('library-starter-empty');
    const list = document.getElementById('library-starter-list');
    const tbody = document.getElementById('library-starter-tbody');
    if (!tbody) return visible;
    if (empty) empty.classList.toggle('hidden', visible.length > 0);
    if (list) list.classList.toggle('hidden', visible.length === 0);
    tbody.replaceChildren();
    for (const item of visible) {
        const row = document.createElement('tr');
        row.dataset.id = item.id;
        row.tabIndex = 0;
        if (item.id === selectedId) row.classList.add('is-selected');
        const nameCell = document.createElement('td');
        nameCell.textContent = item.name;
        const categoryCell = document.createElement('td');
        categoryCell.textContent = starterCategoryLabel(item.category);
        const sizeCell = document.createElement('td');
        sizeCell.textContent = item.dimensions;
        row.append(nameCell, categoryCell, sizeCell);
        const open = () => { selectStarterItem(item.id); };
        row.addEventListener('click', open);
        row.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                open();
            }
        });
        tbody.append(row);
    }
    if (selectedId && !visible.some((item) => item.id === selectedId)) {
        selectedId = null;
        previewToken += 1;
        preview?.clear();
        hideDetail();
        setMessage('library-starter-preview-message', 'Select a Starter Kit item to preview it.', '');
    }
    return visible;
}

async function showStarterPreview(item) {
    const token = ++previewToken;
    setMessage('library-starter-preview-message', LIBRARY_MESSAGES.previewLoading, 'ok');
    try {
        const record = await getStarterGlb(item.id);
        if (token !== previewToken) return;
        await (await ensurePreview()).showBytes(record.bytes);
        if (token !== previewToken) return;
        setMessage('library-starter-preview-message', LIBRARY_MESSAGES.previewReady, 'ok');
    } catch (error) {
        if (token !== previewToken) return;
        preview?.clear();
        log.error('Starter Kit preview failed:', error);
        setMessage('library-starter-preview-message', LIBRARY_MESSAGES.notGlbPayload, 'error');
    }
}

async function selectStarterItem(id) {
    const item = getStarterItem(id);
    if (!item) return;
    selectedId = id;
    markSelected();
    showDetail(item);
    await showStarterPreview(item);
}

async function placeSelected() {
    if (!selectedId) {
        setMessage('library-starter-message', 'Select a Starter Kit item to place.', 'error');
        return;
    }
    const { placeStarterResource } = await import('./libraryPlace.js');
    await placeStarterResource(selectedId, {
        onMessage: (text, kind) => setMessage('library-starter-message', text, kind),
    });
}

async function saveSelected() {
    if (!selectedId) {
        setMessage('library-starter-message', 'Select a Starter Kit item to save.', 'error');
        return;
    }
    const item = getStarterItem(selectedId);
    if (!item) return;
    try {
        const record = await getStarterGlb(item.id);
        if (!looksLikeGlb(record.bytes)) {
            setMessage('library-starter-message', LIBRARY_MESSAGES.notGlbPayload, 'error');
            return;
        }
        const entry = buildFileEntry({
            id: createLibraryId(),
            filename: `${item.id}.glb`,
            name: item.name,
            byteSize: record.bytes.byteLength,
            now: new Date().toISOString(),
        });
        entry.folder = 'Starter Kit';
        entry.tags = sanitizeTags(['starter', item.category, ...(item.tags || [])]);
        await saveLibraryEntry(entry, record.bytes);
        setMessage('library-starter-message', `Saved ${item.name} to My Library.`, 'ok');
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('otherland-library-imported', { detail: { id: entry.id } }));
        }
    } catch (error) {
        log.error('Starter Kit save failed:', error);
        setMessage('library-starter-message', storageFailureMessage(error), 'error');
    }
}

export function setStarterSectionActive(isActive) {
    sectionActive = Boolean(isActive);
    if (!sectionActive || !libraryTabActive) {
        preview?.stop();
        return;
    }
    ensurePreview().then((view) => {
        if (sectionActive && libraryTabActive) view.start();
    }).catch((error) => {
        log.error(error);
        setMessage('library-starter-preview-message', error.message || LIBRARY_MESSAGES.previewUnavailable, 'error');
    });
    renderCategoryPills();
    renderStarterList();
}

export function setStarterLibraryTabActive(isActive) {
    libraryTabActive = Boolean(isActive);
    if (!libraryTabActive) {
        preview?.stop();
        return;
    }
    if (sectionActive) setStarterSectionActive(true);
}

export function initLibraryStarter() {
    if (wired) return;
    wired = true;
    const searchInput = document.getElementById('library-starter-search');
    const placeBtn = document.getElementById('library-starter-place-btn');
    const saveBtn = document.getElementById('library-starter-save-btn');
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            searchQuery = searchInput.value;
            renderStarterList();
        });
    }
    if (placeBtn) placeBtn.addEventListener('click', () => { placeSelected(); });
    if (saveBtn) saveBtn.addEventListener('click', () => { saveSelected(); });
    renderCategoryPills();
    renderStarterList();
    setMessage('library-starter-preview-message', 'Select a Starter Kit item to preview it.', '');
}
