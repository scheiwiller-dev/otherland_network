/**
 * Scene outliner folders and Quick Library list for 3D Edit Mode.
 * Selection, duplicate, delete, and place stay in the scene editor.
 */
import { khetController } from '../khet/controller.js';
import { listLibraryEntries } from '../library/store.js';
import { STARTER_ALL_CATEGORIES, STARTER_CATEGORIES } from '../library/starter/catalog.js';
import {
    QUICK_LIBRARY_MINE,
    QUICK_LIBRARY_STARTER,
    QUICK_LIBRARY_TEMPLATES,
    listQuickLibraryRows,
} from '../library/starter/quickLibrary.js';
import { LIGHT_FIXTURES } from '../lights/definition.js';
import { displayKhetLabel } from '../khet/label.js';
import {
    childFolders,
    itemsInFolder,
    normalizeFolderList,
    unfiledKhets,
} from './outlinerFolders.js';
import { currentOutlinerFolders } from './outlinerPersist.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function friendlyKhetLabel(khet = {}) {
    return displayKhetLabel(khet);
}

export function friendlyLightLabel(light = {}) {
    const fixture = LIGHT_FIXTURES[light.fixture];
    if (fixture?.label) return fixture.label;
    if (light.kind === 'spot') return 'Spotlight';
    return 'Light';
}

export function friendlyPortalLabel(portal = {}) {
    if (portal.destinationLabel && !UUID_RE.test(portal.destinationLabel)) {
        return `${portal.mode || 'door'} · ${portal.destinationLabel}`;
    }
    return portal.mode === 'barrier' ? 'Barrier' : 'Doorway';
}

export const OUTLINER_FOLDERS = [
    { id: 'Scene', label: 'Scene', types: ['SceneObject'] },
    { id: 'Interactive', label: 'Interactive', types: ['InteractiveObject'] },
    { id: 'Mobile', label: 'Mobile', types: ['MobileObject'] },
    { id: 'Avatars', label: 'Avatars', types: ['Avatar'] },
    { id: 'Entities', label: 'Entities', types: ['Entity'] },
];

export function folderForKhetType(khetType) {
    const folder = OUTLINER_FOLDERS.find((entry) => entry.types.includes(khetType));
    return folder ? folder.id : 'Scene';
}

export function groupKhetsByFolder(khets = []) {
    const groups = Object.fromEntries(OUTLINER_FOLDERS.map((folder) => [folder.id, []]));
    for (const khet of khets) {
        if (!khet?.khetId) continue;
        groups[folderForKhetType(khet.khetType)].push(khet);
    }
    return groups;
}

function panel() {
    return document.getElementById('scene-outliner');
}

function libraryDrawer() {
    return document.getElementById('scene-quick-library');
}

export function setOutlinerVisible(visible) {
    const left = document.getElementById('scene-editor-left');
    if (left) {
        left.classList.toggle('hidden', !visible);
        left.style.display = visible ? 'flex' : 'none';
    }
    const outliner = panel();
    if (outliner && visible) {
        outliner.classList.remove('hidden');
        outliner.style.display = 'block';
    }
    const library = libraryDrawer();
    if (library && !visible) {
        library.classList.add('hidden');
        library.style.display = 'none';
    }
}

let selectedFolderId = '';
let outlinerHandlers = {};
const OUTLINER_DOUBLE_CLICK_MS = 350;
let lastOutlinerClick = { key: '', time: 0 };

function isRapidRepeatClick(key, event) {
    const now = Date.now();
    const repeated = Boolean(key) && (
        (event?.detail ?? 0) >= 2
        || (lastOutlinerClick.key === key && now - lastOutlinerClick.time <= OUTLINER_DOUBLE_CLICK_MS)
    );
    lastOutlinerClick = { key: key || '', time: now };
    return repeated;
}

function findDescendant(root, predicate) {
    if (!root) return null;
    if (predicate(root)) return root;
    for (const child of root.children || []) {
        const found = findDescendant(child, predicate);
        if (found) return found;
    }
    return null;
}

function findOutlinerKhetButton(khetId) {
    if (!khetId || typeof document === 'undefined') return null;
    const root = document.getElementById('scene-outliner-folders');
    if (!root) return null;
    if (typeof root.querySelector === 'function') {
        const match = root.querySelector(`[data-khet-id="${khetId}"]`);
        if (match) return match;
    }
    return findDescendant(root, (node) => node?.dataset?.khetId === khetId);
}

function beginKhetRename(button, khet) {
    if (!button?.parentNode || !khet?.khetId) return;
    startInlineRename(button, friendlyKhetLabel(khet), (next) => {
        if (typeof outlinerHandlers.onRenameKhet === 'function') {
            outlinerHandlers.onRenameKhet(khet.khetId, next);
        }
    });
}

export function getSelectedOutlinerFolderId() {
    return selectedFolderId;
}

export function startInlineRename(target, current, onCommit) {
    if (!target || typeof document === 'undefined') return;
    if (!target.parentNode) return;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'scene-outliner-rename';
    input.value = current || '';
    input.maxLength = 80;
    let finished = false;
    const finish = (commit) => {
        if (finished) return;
        finished = true;
        const next = input.value;
        if (input.isConnected) input.replaceWith(target);
        if (commit && typeof onCommit === 'function') onCommit(next);
    };
    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            finish(true);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            finish(false);
        }
    });
    // Defer blur commits so Escape can cancel before the detached input blurs.
    input.addEventListener('blur', () => {
        setTimeout(() => finish(true), 0);
    });
    target.replaceWith(input);
    input.focus();
    input.select();
}

function bindDropTarget(element, folderId) {
    if (!element) return;
    element.addEventListener('dragover', (event) => {
        event.preventDefault();
        element.classList.add('is-drop-target');
    });
    element.addEventListener('dragleave', () => {
        element.classList.remove('is-drop-target');
    });
    element.addEventListener('drop', (event) => {
        event.preventDefault();
        element.classList.remove('is-drop-target');
        const khetId = event.dataTransfer?.getData('text/khet-id');
        const draggedFolderId = event.dataTransfer?.getData('text/folder-id');
        if (khetId && typeof outlinerHandlers.onMoveKhet === 'function') {
            outlinerHandlers.onMoveKhet(khetId, folderId);
        } else if (draggedFolderId && typeof outlinerHandlers.onNestFolder === 'function') {
            outlinerHandlers.onNestFolder(draggedFolderId, folderId);
        }
    });
}

function renderKhetButton(khet, selectedKhetId, onSelect) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.draggable = true;
    button.dataset.khetId = khet.khetId;
    button.textContent = friendlyKhetLabel(khet);
    button.classList.toggle('is-active', khet.khetId === selectedKhetId);
    button.addEventListener('click', (event) => {
        const key = `khet:${khet.khetId}`;
        const repeated = isRapidRepeatClick(key, event);
        if (typeof onSelect === 'function') onSelect(khet.khetId);
        if (!repeated) return;
        lastOutlinerClick = { key: '', time: 0 };
        const live = findOutlinerKhetButton(khet.khetId) || button;
        beginKhetRename(live, khet);
    });
    button.addEventListener('dblclick', (event) => {
        event.preventDefault();
        const live = findOutlinerKhetButton(khet.khetId) || button;
        beginKhetRename(live, khet);
    });
    button.addEventListener('dragstart', (event) => {
        event.dataTransfer?.setData('text/khet-id', khet.khetId);
        event.dataTransfer?.setData('text/plain', khet.khetId);
    });
    item.appendChild(button);
    return item;
}

function renderUserFolder(folder, {
    folders,
    khets,
    selectedKhetId,
    onSelect,
}) {
    const section = document.createElement('details');
    section.open = !folder.collapsed;
    section.className = 'scene-outliner-folder scene-outliner-user-folder';
    section.dataset.folderId = folder.folderId;
    const summary = document.createElement('summary');
    const items = itemsInFolder(khets, folder.folderId);
    const nested = childFolders(folders, folder.folderId);
    summary.textContent = `${folder.name} (${items.length + nested.length})`;
    summary.draggable = true;
    summary.classList.toggle('is-active', folder.folderId === selectedFolderId);
    summary.addEventListener('click', () => {
        selectedFolderId = folder.folderId;
        if (typeof outlinerHandlers.onSelectFolder === 'function') {
            outlinerHandlers.onSelectFolder(folder.folderId);
        }
    });
    summary.addEventListener('dblclick', (event) => {
        event.preventDefault();
        startInlineRename(summary, folder.name, (next) => {
            if (typeof outlinerHandlers.onRenameFolder === 'function') {
                outlinerHandlers.onRenameFolder(folder.folderId, next);
            }
        });
    });
    summary.addEventListener('dragstart', (event) => {
        event.dataTransfer?.setData('text/folder-id', folder.folderId);
    });
    section.dataset.ready = '0';
    section.addEventListener('toggle', () => {
        if (section.dataset.ready !== '1') return;
        if (typeof outlinerHandlers.onToggleFolder === 'function') {
            outlinerHandlers.onToggleFolder(folder.folderId, !section.open);
        }
    });
    queueMicrotask(() => { section.dataset.ready = '1'; });
    bindDropTarget(section, folder.folderId);
    section.appendChild(summary);

    if (!items.length && !nested.length) {
        const empty = document.createElement('p');
        empty.className = 'scene-outliner-empty';
        empty.textContent = 'Empty';
        section.appendChild(empty);
    }
    if (items.length) {
        const list = document.createElement('ul');
        for (const khet of items) {
            list.appendChild(renderKhetButton(khet, selectedKhetId, onSelect));
        }
        section.appendChild(list);
    }
    for (const child of nested) {
        section.appendChild(renderUserFolder(child, { folders, khets, selectedKhetId, onSelect }));
    }
    return section;
}

export function renderOutliner({
    selectedKhetId,
    selectedPortalId,
    selectedScreenId,
    selectedLightId,
    selectedReplicantId,
    onSelect,
    onSelectPortal,
    onSelectScreen,
    onSelectLight,
    onSelectReplicant,
    onRenameKhet,
    onRenameFolder,
    onMoveKhet,
    onNestFolder,
    onToggleFolder,
    onSelectFolder,
    portals = [],
    screens = [],
    lights = [],
    replicants = [],
    folders = currentOutlinerFolders(),
} = {}) {
    outlinerHandlers = {
        onRenameKhet,
        onRenameFolder,
        onMoveKhet,
        onNestFolder,
        onToggleFolder,
        onSelectFolder,
    };
    const root = document.getElementById('scene-outliner-folders');
    if (!root) return;
    root.replaceChildren();
    const allKhets = Object.values(khetController.khets || {});
    const userFolders = normalizeFolderList(folders);
    const unfiled = unfiledKhets(allKhets, userFolders);
    const groups = groupKhetsByFolder(unfiled);

    const userRoot = document.createElement('div');
    userRoot.id = 'scene-outliner-user-folders';
    userRoot.className = 'scene-outliner-user-root';
    bindDropTarget(userRoot, '');
    const userHeading = document.createElement('div');
    userHeading.className = 'scene-outliner-user-heading';
    userHeading.textContent = userFolders.length ? 'Folders' : 'Folders · drop objects here after creating one';
    userRoot.appendChild(userHeading);
    for (const folder of childFolders(userFolders, '')) {
        userRoot.appendChild(renderUserFolder(folder, {
            folders: userFolders,
            khets: allKhets,
            selectedKhetId,
            onSelect,
        }));
    }
    root.appendChild(userRoot);

    for (const folder of OUTLINER_FOLDERS) {
        const items = groups[folder.id];
        const extra = folder.id === 'Entities' ? replicants : [];
        const section = document.createElement('details');
        section.open = true;
        section.className = 'scene-outliner-folder';
        const summary = document.createElement('summary');
        summary.textContent = `${folder.label} (${items.length + extra.length})`;
        section.appendChild(summary);
        bindDropTarget(section, '');

        if (!items.length && !extra.length) {
            const empty = document.createElement('p');
            empty.className = 'scene-outliner-empty';
            empty.textContent = 'None';
            section.appendChild(empty);
        } else {
            const list = document.createElement('ul');
            for (const khet of items) {
                list.appendChild(renderKhetButton(khet, selectedKhetId, onSelect));
            }
            section.appendChild(list);
        }
        if (extra.length) {
            const list = document.createElement('ul');
            for (const replicant of extra) {
                const item = document.createElement('li');
                const button = document.createElement('button');
                button.type = 'button';
                button.textContent = replicant.name || replicant.id;
                button.classList.toggle('is-active', replicant.id === selectedReplicantId);
                button.addEventListener('click', () => {
                    if (typeof onSelectReplicant === 'function') onSelectReplicant(replicant.id);
                });
                item.appendChild(button);
                list.appendChild(item);
            }
            section.appendChild(list);
        }
        root.appendChild(section);
    }

    const portalSection = document.createElement('details');
    portalSection.open = true;
    portalSection.className = 'scene-outliner-folder';
    const portalSummary = document.createElement('summary');
    portalSummary.textContent = `Portals (${portals.length})`;
    portalSection.appendChild(portalSummary);
    if (!portals.length) {
        const empty = document.createElement('p');
        empty.className = 'scene-outliner-empty';
        empty.textContent = 'None';
        portalSection.appendChild(empty);
    } else {
        const list = document.createElement('ul');
        for (const portal of portals) {
            const item = document.createElement('li');
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = friendlyPortalLabel(portal);
            button.classList.toggle('is-active', portal.id === selectedPortalId);
            button.addEventListener('click', () => {
                if (typeof onSelectPortal === 'function') onSelectPortal(portal.id);
            });
            item.appendChild(button);
            list.appendChild(item);
        }
        portalSection.appendChild(list);
    }
    root.appendChild(portalSection);

    const screenSection = document.createElement('details');
    screenSection.open = true;
    screenSection.className = 'scene-outliner-folder';
    const screenSummary = document.createElement('summary');
    screenSummary.textContent = `Screens (${screens.length})`;
    screenSection.appendChild(screenSummary);
    if (!screens.length) {
        const empty = document.createElement('p');
        empty.className = 'scene-outliner-empty';
        empty.textContent = 'None';
        screenSection.appendChild(empty);
    } else {
        const list = document.createElement('ul');
        for (const screen of screens) {
            const item = document.createElement('li');
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = screen.title || screen.url || screen.id;
            button.classList.toggle('is-active', screen.id === selectedScreenId);
            button.addEventListener('click', () => {
                if (typeof onSelectScreen === 'function') onSelectScreen(screen.id);
            });
            item.appendChild(button);
            list.appendChild(item);
        }
        screenSection.appendChild(list);
    }
    root.appendChild(screenSection);

    const lightSection = document.createElement('details');
    lightSection.open = true;
    lightSection.className = 'scene-outliner-folder';
    const lightSummary = document.createElement('summary');
    lightSummary.textContent = `Lights (${lights.length})`;
    lightSection.appendChild(lightSummary);
    if (!lights.length) {
        const empty = document.createElement('p');
        empty.className = 'scene-outliner-empty';
        empty.textContent = 'None';
        lightSection.appendChild(empty);
    } else {
        const list = document.createElement('ul');
        for (const light of lights) {
            const item = document.createElement('li');
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = friendlyLightLabel(light);
            button.classList.toggle('is-active', light.lightId === selectedLightId);
            button.addEventListener('click', () => {
                if (typeof onSelectLight === 'function') onSelectLight(light.lightId);
            });
            item.appendChild(button);
            list.appendChild(item);
        }
        lightSection.appendChild(list);
    }
    root.appendChild(lightSection);
}

let quickLibrarySource = QUICK_LIBRARY_MINE;
let quickLibraryQuery = '';
let quickLibraryCategory = STARTER_ALL_CATEGORIES;
let quickLibraryPlace = null;
let quickLibraryStarterPlace = null;
let quickLibraryTemplatePlace = null;

function renderQuickLibraryChrome() {
    const tabs = document.getElementById('scene-quick-library-tabs');
    if (tabs) {
        tabs.querySelectorAll('[data-source]').forEach((button) => {
            button.classList.toggle('is-active', button.dataset.source === quickLibrarySource);
        });
    }
    const filters = document.getElementById('scene-quick-library-filters');
    if (filters) filters.classList.toggle('hidden', quickLibrarySource !== QUICK_LIBRARY_STARTER);
    const search = document.getElementById('scene-quick-library-search');
    if (search) {
        search.placeholder = quickLibrarySource === QUICK_LIBRARY_TEMPLATES
            ? 'Search room templates'
            : 'Search';
    }
    const pills = document.getElementById('scene-quick-library-categories');
    if (pills && pills.dataset.ready !== '1') {
        pills.replaceChildren();
        for (const category of STARTER_CATEGORIES) {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.category = category.id;
            button.textContent = category.label;
            button.addEventListener('click', () => {
                quickLibraryCategory = category.id;
                renderQuickLibrary({
                    onPlace: quickLibraryPlace,
                    onPlaceStarter: quickLibraryStarterPlace,
                    onSpawnTemplate: quickLibraryTemplatePlace,
                });
            });
            pills.appendChild(button);
        }
        pills.dataset.ready = '1';
    }
    if (pills) {
        pills.querySelectorAll('[data-category]').forEach((button) => {
            button.classList.toggle('is-active', button.dataset.category === quickLibraryCategory);
        });
    }
}

export function bindQuickLibraryChrome({ onPlace, onPlaceStarter, onSpawnTemplate } = {}) {
    quickLibraryPlace = onPlace || quickLibraryPlace;
    quickLibraryStarterPlace = onPlaceStarter || quickLibraryStarterPlace;
    quickLibraryTemplatePlace = onSpawnTemplate || quickLibraryTemplatePlace;
    const tabs = document.getElementById('scene-quick-library-tabs');
    if (tabs && tabs.dataset.bound !== '1') {
        tabs.dataset.bound = '1';
        tabs.addEventListener('click', (event) => {
            const button = event.target.closest('[data-source]');
            if (!button) return;
            if (button.dataset.source === QUICK_LIBRARY_STARTER) quickLibrarySource = QUICK_LIBRARY_STARTER;
            else if (button.dataset.source === QUICK_LIBRARY_TEMPLATES) quickLibrarySource = QUICK_LIBRARY_TEMPLATES;
            else quickLibrarySource = QUICK_LIBRARY_MINE;
            renderQuickLibrary({
                onPlace: quickLibraryPlace,
                onPlaceStarter: quickLibraryStarterPlace,
                onSpawnTemplate: quickLibraryTemplatePlace,
            });
        });
    }
    const search = document.getElementById('scene-quick-library-search');
    if (search && search.dataset.bound !== '1') {
        search.dataset.bound = '1';
        search.addEventListener('input', () => {
            quickLibraryQuery = search.value;
            renderQuickLibrary({
                onPlace: quickLibraryPlace,
                onPlaceStarter: quickLibraryStarterPlace,
                onSpawnTemplate: quickLibraryTemplatePlace,
            });
        });
    }
}

export async function renderQuickLibrary({ onPlace, onPlaceStarter, onSpawnTemplate } = {}) {
    const list = document.getElementById('scene-quick-library-list');
    const empty = document.getElementById('scene-quick-library-empty');
    if (!list) return;
    if (onPlace) quickLibraryPlace = onPlace;
    if (onPlaceStarter) quickLibraryStarterPlace = onPlaceStarter;
    if (onSpawnTemplate) quickLibraryTemplatePlace = onSpawnTemplate;
    renderQuickLibraryChrome();
    list.replaceChildren();
    let entries = [];
    try {
        entries = await listLibraryEntries();
    } catch {
        entries = [];
    }
    const rows = listQuickLibraryRows({
        source: quickLibrarySource,
        libraryEntries: entries,
        query: quickLibraryQuery,
        category: quickLibraryCategory,
    });
    if (empty) {
        empty.classList.toggle('hidden', rows.length > 0);
        empty.textContent = quickLibrarySource === QUICK_LIBRARY_STARTER
            ? 'No Starter Kit items match this filter.'
            : quickLibrarySource === QUICK_LIBRARY_TEMPLATES
                ? 'No room templates match this search.'
                : 'No Library resources yet.';
    }
    for (const row of rows) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = row.detail ? `${row.label} · ${row.detail}` : row.label;
        button.addEventListener('click', () => {
            if (row.kind === QUICK_LIBRARY_STARTER) {
                if (typeof quickLibraryStarterPlace === 'function') quickLibraryStarterPlace(row.id);
            } else if (row.kind === QUICK_LIBRARY_TEMPLATES) {
                if (typeof quickLibraryTemplatePlace === 'function') quickLibraryTemplatePlace(row.id);
            } else if (typeof quickLibraryPlace === 'function') {
                quickLibraryPlace(row.id);
            }
        });
        list.appendChild(button);
    }
}

export function bindOutlinerChrome({
    onDuplicate,
    onDelete,
    onToggleLibrary,
    onCreateFolder,
    onRenameFolder,
    onDeleteFolder,
    onRenameKhet,
} = {}) {
    const bind = (id, handler) => {
        const el = document.getElementById(id);
        if (el && el.dataset.bound !== '1') {
            el.dataset.bound = '1';
            el.addEventListener('click', handler);
        }
    };
    bind('scene-editor-duplicate', () => { if (onDuplicate) onDuplicate(); });
    bind('scene-editor-delete', () => { if (onDelete) onDelete(); });
    bind('scene-editor-outliner-delete', () => { if (onDelete) onDelete(); });
    bind('scene-quick-library-toggle', () => { if (onToggleLibrary) onToggleLibrary(); });
    bind('scene-editor-outliner-new-folder', () => { if (onCreateFolder) onCreateFolder(); });
    bind('scene-editor-outliner-rename-folder', () => { if (onRenameFolder) onRenameFolder(); });
    bind('scene-editor-outliner-delete-folder', () => { if (onDeleteFolder) onDeleteFolder(); });
    bind('scene-editor-outliner-rename', () => { if (onRenameKhet) onRenameKhet(); });
}
