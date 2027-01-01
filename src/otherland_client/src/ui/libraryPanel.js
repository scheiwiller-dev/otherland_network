/**
 * Library tab: local catalogue, 3D upload, URL source, and preview.
 * Guest and TreeHouse use this without Administrator or a user node.
 * Uploaded models are converted to GLB, then stored in OtherlandLibrary.
 */
import { fetchRemoteGlb } from '../library/remote.js';
import {
    deleteLibraryEntry,
    getLibraryBytes,
    getLibraryEntry,
    getLibraryStorageStats,
    listLibraryEntries,
    migrateLegacyLibrary,
    saveLibraryEntry,
} from '../library/store.js';
import {
    LIBRARY_ALL_FOLDERS,
    LIBRARY_MESSAGES,
    buildFileEntry,
    buildUrlEntry,
    createLibraryId,
    entrySourceLine,
    filterLibraryEntries,
    formatByteSize,
    formatStorageUsage,
    formatTags,
    listLibraryFolders,
    looksLikeGlb,
    renameEntry,
    sourceLabel,
    storageFailureMessage,
    updateEntryMeta,
    validateRemoteUrl,
} from '../library/model.js';
import { showConfirmDialog, showNoticeDialog } from './dialogs.js';
import { initLibrarySources } from './librarySources.js';
import {
    initLibraryStarter,
    setStarterLibraryTabActive,
    setStarterSectionActive,
} from './libraryStarter.js';
import { initLibraryRooms, renderRoomTemplateList } from './libraryRooms.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('ui/libraryPanel');

let preview = null;
let previewPromise = null;
let active = false;
let wired = false;
let selectedId = null;
let shownId = null;
let shownOk = false;
let previewToken = 0;
let ready = Promise.resolve();
let searchQuery = '';
let folderFilter = LIBRARY_ALL_FOLDERS;
let librarySection = 'mine';

function nowIso() {
    return new Date().toISOString();
}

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
            const canvas = document.getElementById('library-preview-canvas');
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

function showDetail(entry) {
    const actions = document.getElementById('library-detail-actions');
    const name = document.getElementById('library-rename-input');
    const folder = document.getElementById('library-folder-input');
    const tags = document.getElementById('library-tags-input');
    const source = document.getElementById('library-detail-source');
    if (actions) actions.classList.remove('hidden');
    if (name && document.activeElement !== name) name.value = entry.name;
    if (folder && document.activeElement !== folder) folder.value = entry.folder || '';
    if (tags && document.activeElement !== tags) tags.value = formatTags(entry.tags);
    if (source) source.textContent = entrySourceLine(entry);
    setMessage('library-detail-message', '', '');
}

function hideDetail() {
    const actions = document.getElementById('library-detail-actions');
    if (actions) actions.classList.add('hidden');
    const source = document.getElementById('library-detail-source');
    if (source) source.textContent = '';
    setMessage('library-detail-message', '', '');
}

function markSelectedRow() {
    const rows = document.querySelectorAll('#library-object-tbody tr');
    rows.forEach((row) => {
        row.classList.toggle('is-selected', row.dataset.id === selectedId);
    });
}

function renderFolderFilter(entries) {
    const select = document.getElementById('library-folder-filter');
    if (!select) return;
    const previous = folderFilter;
    select.replaceChildren();
    const all = document.createElement('option');
    all.value = LIBRARY_ALL_FOLDERS;
    all.textContent = 'All folders';
    select.appendChild(all);
    const unfiled = document.createElement('option');
    unfiled.value = '';
    unfiled.textContent = 'Unfiled';
    select.appendChild(unfiled);
    for (const folder of listLibraryFolders(entries)) {
        const option = document.createElement('option');
        option.value = folder;
        option.textContent = folder;
        select.appendChild(option);
    }
    const values = Array.from(select.options).map((option) => option.value);
    select.value = values.includes(previous) ? previous : LIBRARY_ALL_FOLDERS;
    folderFilter = select.value;
}

async function renderStorageUsage() {
    const el = document.getElementById('library-storage-usage');
    if (!el) return;
    try {
        const stats = await getLibraryStorageStats();
        el.textContent = formatStorageUsage(stats);
    } catch (error) {
        log.error('Library storage stats failed:', error);
        el.textContent = '';
    }
}

async function renderList() {
    const entries = await listLibraryEntries();
    const visible = filterLibraryEntries(entries, { query: searchQuery, folder: folderFilter });
    const empty = document.getElementById('library-empty');
    const list = document.getElementById('library-object-list');
    const tbody = document.getElementById('library-object-tbody');
    if (!tbody) return entries;

    renderFolderFilter(entries);
    await renderStorageUsage();

    if (empty) {
        empty.classList.toggle('hidden', visible.length > 0);
        empty.textContent = entries.length
            ? 'No resources match this search or folder.'
            : 'No resources yet. Upload a 3D file or paste a URL.';
    }
    if (list) list.classList.toggle('hidden', visible.length === 0);
    tbody.replaceChildren();

    for (const entry of visible) {
        const row = document.createElement('tr');
        row.dataset.id = entry.id;
        row.tabIndex = 0;
        if (entry.id === selectedId) row.classList.add('is-selected');

        const nameCell = document.createElement('td');
        nameCell.textContent = entry.name;
        const folderCell = document.createElement('td');
        folderCell.textContent = entry.folder || '—';
        const sourceCell = document.createElement('td');
        sourceCell.textContent = sourceLabel(entry);
        const sizeCell = document.createElement('td');
        sizeCell.textContent = formatByteSize(entry.byteSize);

        row.append(nameCell, folderCell, sourceCell, sizeCell);
        const open = () => { selectEntry(entry.id); };
        row.addEventListener('click', open);
        row.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                open();
            }
        });
        tbody.append(row);
    }

    if (selectedId && !entries.some((entry) => entry.id === selectedId)) {
        selectedId = null;
        shownId = null;
        shownOk = false;
        preview?.clear();
        hideDetail();
        setMessage('library-preview-message', LIBRARY_MESSAGES.previewIdle, '');
    }
    return entries;
}

async function rememberSize(id, byteSize) {
    const current = await getLibraryEntry(id);
    if (!current || current.byteSize === byteSize) return;
    await saveLibraryEntry({ ...current, byteSize });
}

async function showPreview(entry) {
    const token = ++previewToken;
    shownId = entry.id;
    shownOk = false;
    try {
        (await ensurePreview()).clear();
    } catch (error) {
        setMessage('library-preview-message', error.message || LIBRARY_MESSAGES.previewUnavailable, 'error');
        return { ok: false, message: LIBRARY_MESSAGES.previewUnavailable };
    }
    setMessage('library-preview-message', LIBRARY_MESSAGES.previewLoading, 'ok');

    try {
        let bytes = null;
        if (entry.source === 'url') {
            const result = await fetchRemoteGlb(entry.url);
            if (token !== previewToken) return { ok: false, stale: true };
            if (!result.ok) {
                setMessage('library-preview-message', result.message, 'error');
                return { ok: false, message: result.message };
            }
            bytes = result.bytes;
            await rememberSize(entry.id, bytes.byteLength);
        } else {
            bytes = await getLibraryBytes(entry.id);
            if (token !== previewToken) return { ok: false, stale: true };
            if (!bytes || !looksLikeGlb(bytes)) {
                setMessage('library-preview-message', LIBRARY_MESSAGES.notGlbPayload, 'error');
                return { ok: false, message: LIBRARY_MESSAGES.notGlbPayload };
            }
        }

        await (await ensurePreview()).showBytes(bytes);
        if (token !== previewToken) return { ok: false, stale: true };
        shownOk = true;
        setMessage('library-preview-message', LIBRARY_MESSAGES.previewReady, 'ok');
        await renderList();
        return { ok: true };
    } catch (error) {
        if (token !== previewToken) return { ok: false, stale: true };
        preview?.clear();
        const message = LIBRARY_MESSAGES.notGlbPayload;
        log.error('Library preview failed:', error);
        setMessage('library-preview-message', message, 'error');
        return { ok: false, message };
    }
}

async function selectEntry(id) {
    if (id === selectedId && shownId === id && shownOk) {
        markSelectedRow();
        return { ok: true };
    }
    const entry = await getLibraryEntry(id);
    if (!entry) return { ok: false };
    selectedId = id;
    markSelectedRow();
    showDetail(entry);
    return showPreview(entry);
}

async function addFiles(fileList, nameValue) {
    await ready;
    const input = document.getElementById('library-upload-input');
    const nameInput = document.getElementById('library-description-input');
    const files = Array.from(fileList || []);
    if (!files.length) {
        setMessage('library-upload-message', 'Choose a 3D file to add.', 'error');
        return;
    }

    let converted;
    try {
        const { convertFilesToGlb } = await import('../library/convert.js');
        converted = await convertFilesToGlb(files, {
            onStatus: (text) => setMessage('library-upload-message', text, 'ok'),
        });
    } catch (error) {
        log.error('Library convert failed:', error);
        setMessage('library-upload-message', error && error.message ? error.message : LIBRARY_MESSAGES.notGlb, 'error');
        return;
    }

    const bytes = converted.bytes;
    if (!looksLikeGlb(bytes)) {
        setMessage('library-upload-message', LIBRARY_MESSAGES.notGlbPayload, 'error');
        return;
    }
    const token = ++previewToken;

    const entry = buildFileEntry({
        id: createLibraryId(),
        filename: converted.fileName,
        name: nameValue != null ? nameValue : (nameInput ? nameInput.value : ''),
        byteSize: bytes.byteLength,
        now: nowIso(),
    });

    try {
        const view = await ensurePreview();
        if (token !== previewToken) return;
        view.clear();
        await view.showBytes(bytes);
        if (token !== previewToken) return;
    } catch (error) {
        preview?.clear();
        log.error('Library file preview failed:', error);
        setMessage('library-upload-message', LIBRARY_MESSAGES.notGlbPayload, 'error');
        setMessage('library-preview-message', LIBRARY_MESSAGES.notGlbPayload, 'error');
        return;
    }

    try {
        await saveLibraryEntry(entry, bytes);
    } catch (error) {
        preview?.clear();
        log.error('Library save failed:', error);
        setMessage('library-upload-message', storageFailureMessage(error), 'error');
        return;
    }

    if (input) input.value = '';
    if (nameInput) nameInput.value = '';
    selectedId = entry.id;
    shownId = entry.id;
    shownOk = true;
    await renderList();
    showDetail(entry);
    setMessage('library-preview-message', LIBRARY_MESSAGES.previewReady, 'ok');
    const warningText = converted.warnings && converted.warnings.length
        ? ` ${converted.warnings.join(' ')}`
        : '';
    setMessage('library-upload-message', `Added ${entry.name}.${warningText}`, 'ok');
}

async function addFile() {
    const input = document.getElementById('library-upload-input');
    await addFiles(input && input.files ? input.files : []);
}

async function addUrl() {
    await ready;
    const input = document.getElementById('library-url-input');
    const nameInput = document.getElementById('library-url-name-input');
    const check = validateRemoteUrl(input ? input.value : '');
    if (!check.ok) {
        setMessage('library-upload-message', check.message, 'error');
        return;
    }

    const entry = buildUrlEntry({
        id: createLibraryId(),
        url: check.href,
        name: nameInput ? nameInput.value : '',
        now: nowIso(),
    });

    try {
        await saveLibraryEntry(entry);
    } catch (error) {
        log.error('Library URL save failed:', error);
        setMessage('library-upload-message', storageFailureMessage(error), 'error');
        return;
    }

    if (input) input.value = '';
    if (nameInput) nameInput.value = '';
    selectedId = entry.id;
    await renderList();
    showDetail(entry);
    const result = await showPreview(entry);
    if (result && result.stale) return;
    if (result && result.ok) {
        setMessage('library-upload-message', 'Saved the URL.', 'ok');
    } else {
        setMessage('library-upload-message', `Saved the URL. ${result && result.message ? result.message : LIBRARY_MESSAGES.cors}`, 'error');
    }
}

async function renameSelected() {
    await ready;
    if (!selectedId) return;
    const nameInput = document.getElementById('library-rename-input');
    const current = await getLibraryEntry(selectedId);
    if (!current) return;
    const result = renameEntry(current, nameInput ? nameInput.value : '', nowIso());
    if (!result.ok) {
        setMessage('library-detail-message', result.message, 'error');
        return;
    }
    try {
        await saveLibraryEntry(result.entry);
    } catch (error) {
        setMessage('library-detail-message', storageFailureMessage(error), 'error');
        return;
    }
    await renderList();
    showDetail(result.entry);
    setMessage('library-detail-message', 'Name saved.', 'ok');
}

async function saveSelectedMeta() {
    await ready;
    if (!selectedId) return;
    const current = await getLibraryEntry(selectedId);
    if (!current) return;
    const folderInput = document.getElementById('library-folder-input');
    const tagsInput = document.getElementById('library-tags-input');
    const result = updateEntryMeta(current, {
        folder: folderInput ? folderInput.value : '',
        tags: tagsInput ? tagsInput.value : '',
    }, nowIso());
    try {
        await saveLibraryEntry(result.entry);
    } catch (error) {
        setMessage('library-detail-message', storageFailureMessage(error), 'error');
        return;
    }
    await renderList();
    showDetail(result.entry);
    setMessage('library-detail-message', 'Folder and tags saved.', 'ok');
}

async function placeSelected() {
    await ready;
    if (!selectedId) {
        setMessage('library-detail-message', 'Select a resource to place.', 'error');
        return;
    }
    const { placeLibraryResource } = await import('./libraryPlace.js');
    await placeLibraryResource(selectedId, {
        onMessage: (text, kind) => setMessage('library-detail-message', text, kind),
    });
}

async function exportLibrary() {
    await ready;
    try {
        const { buildLibraryBackup, downloadBackupBundle } = await import('../library/backup.js');
        const bundle = await buildLibraryBackup({ includeTreehouse: true });
        downloadBackupBundle(bundle);
        setMessage('library-upload-message', 'Exported your Library and TreeHouse backup.', 'ok');
        await showNoticeDialog({
            title: 'Library',
            message: 'Downloaded a portable backup of your Library and TreeHouse.',
        });
    } catch (error) {
        log.error('Library export failed:', error);
        setMessage('library-upload-message', 'Could not export this Library.', 'error');
    }
}

async function importLibraryFile(file) {
    await ready;
    if (!file) return;
    let text;
    try {
        text = await file.text();
    } catch (error) {
        log.error('Library backup read failed:', error);
        setMessage('library-upload-message', 'Could not read this backup file.', 'error');
        return;
    }
    const { parseBackupText, importLibraryBackup } = await import('../library/backup.js');
    const parsed = parseBackupText(text);
    if (!parsed.ok) {
        setMessage('library-upload-message', parsed.message, 'error');
        await showNoticeDialog({ title: 'Library', message: parsed.message });
        return;
    }
    try {
        const result = await importLibraryBackup(parsed.bundle, {
            confirmDuplicate: async (existing) => showConfirmDialog({
                title: 'Library',
                message: `“${existing.name}” is already in your Library. Replace existing duplicates from this backup?`,
                confirmLabel: 'Replace',
                cancelLabel: 'Skip duplicates',
            }),
        });
        if (!result.ok) {
            setMessage('library-upload-message', result.message, 'error');
            return;
        }
        await renderList();
        const extra = result.warnings && result.warnings.length ? ` ${result.warnings.join(' ')}` : '';
        const treehouse = result.treehouseImported
            ? ` Restored ${result.treehouseImported} TreeHouse object${result.treehouseImported === 1 ? '' : 's'}.`
            : '';
        const message = `Imported ${result.imported} resource${result.imported === 1 ? '' : 's'}. Skipped ${result.skipped}.${treehouse}${extra}`;
        setMessage('library-upload-message', message, result.imported || result.treehouseImported ? 'ok' : 'error');
        await showNoticeDialog({ title: 'Library', message });
    } catch (error) {
        log.error('Library import failed:', error);
        setMessage('library-upload-message', storageFailureMessage(error), 'error');
    }
}

async function removeSelected() {
    await ready;
    if (!selectedId) return;
    const confirmed = await showConfirmDialog({
        title: 'Library',
        message: 'Remove this resource from your library?',
        confirmLabel: 'Remove',
        cancelLabel: 'Keep',
        danger: true,
    });
    if (!confirmed) return;
    const id = selectedId;
    try {
        await deleteLibraryEntry(id);
    } catch (error) {
        log.error('Library delete failed:', error);
        setMessage('library-detail-message', storageFailureMessage(error), 'error');
        return;
    }
    if (selectedId === id) {
        selectedId = null;
        shownId = null;
        shownOk = false;
        previewToken += 1;
        preview?.clear();
        hideDetail();
        setMessage('library-preview-message', LIBRARY_MESSAGES.previewIdle, '');
    }
    setMessage('library-upload-message', 'Removed from your library.', 'ok');
    await renderList();
}

/**
 * Refresh library.
 * @returns {*}
 */
export function refreshLibrary() {
    return ready.then(() => renderList()).catch((error) => {
        log.error('Library refresh failed:', error);
        setMessage('library-upload-message', LIBRARY_MESSAGES.storageFailed, 'error');
    });
}

function applyLibrarySection(section) {
    librarySection = section === 'starter' || section === 'sources' || section === 'templates' ? section : 'mine';
    const buttons = document.querySelectorAll('#library-section-tabs [data-section]');
    buttons.forEach((button) => {
        button.classList.toggle('is-active', button.dataset.section === librarySection);
    });
    const mine = document.getElementById('library-mine-section');
    const starter = document.getElementById('library-starter-section');
    const templates = document.getElementById('library-templates-section');
    const sources = document.getElementById('library-sources-section');
    const upload = document.getElementById('library-upload-section');
    if (mine) mine.classList.toggle('hidden', librarySection !== 'mine');
    if (starter) starter.classList.toggle('hidden', librarySection !== 'starter');
    if (templates) templates.classList.toggle('hidden', librarySection !== 'templates');
    if (sources) sources.classList.toggle('hidden', librarySection !== 'sources');
    if (upload) upload.classList.toggle('hidden', librarySection !== 'mine');
    if (librarySection === 'mine') {
        preview?.start();
        setStarterSectionActive(false);
    } else if (librarySection === 'starter') {
        preview?.stop();
        setStarterSectionActive(true);
    } else {
        preview?.stop();
        setStarterSectionActive(false);
        if (librarySection === 'templates') renderRoomTemplateList();
    }
}

/**
 * Set library active.
 * @param {boolean} isActive
 * @returns {*}
 */
export function setLibraryActive(isActive) {
    active = isActive;
    setStarterLibraryTabActive(isActive);
    if (!isActive) {
        preview?.stop();
        return;
    }
    if (librarySection === 'mine') {
        ensurePreview().then((view) => {
            if (active && librarySection === 'mine') view.start();
        }).catch((error) => {
            log.error(error);
            setMessage('library-preview-message', error.message || LIBRARY_MESSAGES.previewUnavailable, 'error');
        });
    }
    refreshLibrary();
}

/**
 * Initialize library panel.
 * @returns {*}
 * Side effect: Reads or writes browser storage.
 * Side effect: Touches the DOM.
 */
export function initLibraryPanel() {
    if (wired) return;
    wired = true;
    ready = migrateLegacyLibrary(localStorage).catch((error) => {
        log.error('Library migration failed:', error);
    });

    const uploadBtn = document.getElementById('library-upload-btn');
    const urlBtn = document.getElementById('library-url-btn');
    const renameBtn = document.getElementById('library-rename-btn');
    const deleteBtn = document.getElementById('library-delete-btn');
    const metaBtn = document.getElementById('library-meta-btn');
    const placeBtn = document.getElementById('library-place-here-btn');
    const exportBtn = document.getElementById('library-export-btn');
    const importBtn = document.getElementById('library-import-btn');
    const importInput = document.getElementById('library-import-input');
    const searchInput = document.getElementById('library-search-input');
    const folderSelect = document.getElementById('library-folder-filter');
    const renameInput = document.getElementById('library-rename-input');
    const urlInput = document.getElementById('library-url-input');
    const tab = document.getElementById('library-tab');

    if (uploadBtn) uploadBtn.addEventListener('click', () => { addFile(); });
    if (urlBtn) urlBtn.addEventListener('click', () => { addUrl(); });
    if (renameBtn) renameBtn.addEventListener('click', () => { renameSelected(); });
    if (deleteBtn) deleteBtn.addEventListener('click', () => { removeSelected(); });
    if (metaBtn) metaBtn.addEventListener('click', () => { saveSelectedMeta(); });
    if (placeBtn) placeBtn.addEventListener('click', () => { placeSelected(); });
    if (exportBtn) exportBtn.addEventListener('click', () => { exportLibrary(); });
    if (importBtn) importBtn.addEventListener('click', () => { importInput && importInput.click(); });
    if (importInput) {
        importInput.addEventListener('change', () => {
            const file = importInput.files && importInput.files[0];
            importInput.value = '';
            importLibraryFile(file);
        });
    }
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            searchQuery = searchInput.value;
            renderList();
        });
    }
    if (folderSelect) {
        folderSelect.addEventListener('change', () => {
            folderFilter = folderSelect.value;
            renderList();
        });
    }
    if (tab) {
        tab.addEventListener('dragover', (event) => {
            event.preventDefault();
            tab.classList.add('is-drop-target');
        });
        tab.addEventListener('dragleave', (event) => {
            if (event.target === tab) tab.classList.remove('is-drop-target');
        });
        tab.addEventListener('drop', (event) => {
            event.preventDefault();
            tab.classList.remove('is-drop-target');
            const files = event.dataTransfer && event.dataTransfer.files;
            if (files && files.length) addFiles(files);
        });
    }
    if (renameInput) {
        renameInput.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                renameSelected();
            }
        });
    }
    if (urlInput) {
        urlInput.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                addUrl();
            }
        });
    }

    initLibrarySources();
    initLibraryStarter();
    initLibraryRooms();
    const sectionTabs = document.getElementById('library-section-tabs');
    if (sectionTabs) {
        sectionTabs.addEventListener('click', (event) => {
            const button = event.target.closest('[data-section]');
            if (!button) return;
            applyLibrarySection(button.dataset.section);
        });
    }
    applyLibrarySection('mine');
    window.addEventListener('otherland-library-imported', () => {
        refreshLibrary();
    });
}
