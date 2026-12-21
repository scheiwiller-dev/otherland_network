/**
 * Scene outliner folders and Quick Library list for 3D Edit Mode.
 * Selection, duplicate, delete, and place stay in the scene editor.
 */
import { khetController } from '../khet/controller.js';
import { listLibraryEntries } from '../library/store.js';
import { sourceLabel } from '../library/model.js';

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
    for (const el of [panel(), libraryDrawer()]) {
        if (!el) continue;
        el.classList.toggle('hidden', !visible);
        el.style.display = visible ? 'block' : 'none';
    }
}

export function renderOutliner({
    selectedKhetId,
    selectedPortalId,
    selectedScreenId,
    selectedReplicantId,
    onSelect,
    onSelectPortal,
    onSelectScreen,
    onSelectReplicant,
    portals = [],
    screens = [],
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
                button.textContent = khet.khetId;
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
            button.textContent = `${portal.mode} · ${portal.destinationLabel || portal.id}`;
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
}

export async function renderQuickLibrary({ onPlace } = {}) {
    const list = document.getElementById('scene-quick-library-list');
    const empty = document.getElementById('scene-quick-library-empty');
    if (!list) return;
    list.replaceChildren();
    let entries = [];
    try {
        entries = await listLibraryEntries();
    } catch {
        entries = [];
    }
    if (empty) empty.classList.toggle('hidden', entries.length > 0);
    for (const entry of entries) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = `${entry.name} (${sourceLabel(entry)})`;
        button.addEventListener('click', () => {
            if (typeof onPlace === 'function') onPlace(entry.id);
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
    bind('scene-quick-library-toggle', () => { if (onToggleLibrary) onToggleLibrary(); });
}
