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
import { getStarterItem, STARTER_ITEMS } from '../library/starter/catalog.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function friendlyKhetLabel(khet = {}) {
    const named = String(khet.name || khet.label || '').trim();
    if (named && !UUID_RE.test(named)) return named;
    const starter = getStarterItem(khet.starterId);
    if (starter?.name) return starter.name;
    const haystack = `${khet.khetId || ''} ${khet.hash || ''}`.toLowerCase();
    const catalogHit = STARTER_ITEMS.find((item) => haystack.includes(item.id) || haystack.includes(item.name.toLowerCase()));
    if (catalogHit) return catalogHit.name;
    if (khet.khetType === 'InteractiveObject') return 'Interactive Object';
    if (khet.khetType === 'MobileObject') return 'Mobile Object';
    if (khet.khetType === 'Avatar') return 'Avatar';
    return 'Scene Object';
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
    portals = [],
    screens = [],
    lights = [],
    replicants = [],
} = {}) {
    const root = document.getElementById('scene-outliner-folders');
    if (!root) return;
    root.replaceChildren();
    const groups = groupKhetsByFolder(Object.values(khetController.khets || {}));

    for (const folder of OUTLINER_FOLDERS) {
        const items = groups[folder.id];
        const extra = folder.id === 'Entities' ? replicants : [];
        const section = document.createElement('details');
        section.open = true;
        section.className = 'scene-outliner-folder';
        const summary = document.createElement('summary');
        summary.textContent = `${folder.label} (${items.length + extra.length})`;
        section.appendChild(summary);

        if (!items.length && !extra.length) {
            const empty = document.createElement('p');
            empty.className = 'scene-outliner-empty';
            empty.textContent = 'None';
            section.appendChild(empty);
        } else {
            const list = document.createElement('ul');
            for (const khet of items) {
                const item = document.createElement('li');
                const button = document.createElement('button');
                button.type = 'button';
                button.textContent = friendlyKhetLabel(khet);
                button.classList.toggle('is-active', khet.khetId === selectedKhetId);
                button.addEventListener('click', () => {
                    if (typeof onSelect === 'function') onSelect(khet.khetId);
                });
                item.appendChild(button);
                list.appendChild(item);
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

export function bindOutlinerChrome({ onDuplicate, onDelete, onToggleLibrary } = {}) {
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
}
