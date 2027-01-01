/**
 * Outliner folder, label, and double-click rename actions for 3D Edit Mode.
 * Persistence writes TreeHouse local state or the owned node; the coordinator
 * supplies selection and HUD refresh so this module never imports sceneEditor.
 */
import { nodeSettings } from '../runtime/nodeState.js';
import { khetController } from '../khet/controller.js';
import { saveToCache } from '../storage/idbCache.js';
import { getUserNodeActor } from '../nodes/nodeManager.js';
import { displayKhetLabel, normalizeKhetLabel } from '../khet/label.js';
import { showConfirmDialog, showPromptDialog } from '../ui/dialogs.js';
import { getSelectedOutlinerFolderId } from './outliner.js';
import {
    assignItemFolder,
    createFolder,
    deleteFolderSafely,
    renameFolder,
    uniqueFolderName,
} from './outlinerFolders.js';
import {
    currentOutlinerFolders,
    persistOutlinerWorld,
    setCachedOutlinerFolders,
} from './outlinerPersist.js';

const noop = () => {};
let host = {
    selectedKhetId: null,
    refreshHud: noop,
    refreshEditorChrome: noop,
};

export function configureOutlinerActions(nextHost) {
    host = nextHost;
}

export async function persistSceneOrganization() {
    if (nodeSettings.nodeType === 0) {
        for (const khet of Object.values(khetController.khets || {})) {
            if (!khet?.khetId || !nodeSettings.localKhets[khet.khetId]) continue;
            nodeSettings.localKhets[khet.khetId] = {
                ...nodeSettings.localKhets[khet.khetId],
                label: khet.label || '',
                folderId: khet.folderId || '',
                name: khet.name || khet.label || '',
                starterId: khet.starterId || nodeSettings.localKhets[khet.khetId].starterId || '',
            };
        }
        nodeSettings.saveLocalKhets?.();
        for (const khet of Object.values(khetController.khets || {})) {
            if (khet?.khetId && khet.gltfData) await saveToCache(khet.khetId, khet);
        }
    } else {
        for (const khet of Object.values(khetController.khets || {})) {
            if (khet?.khetId && khet.gltfData) await saveToCache(khet.khetId, khet);
        }
    }
    return persistOutlinerWorld(khetController.khets, currentOutlinerFolders(), {
        getActor: async () => getUserNodeActor(),
    });
}

export async function applyKhetLabel(khetId, nextLabel) {
    const khet = khetController.getKhet(khetId);
    if (!khet) return;
    const label = normalizeKhetLabel(nextLabel) || displayKhetLabel(khet);
    khet.label = label;
    khet.name = label;
    await persistSceneOrganization();
    host.refreshHud();
    host.refreshEditorChrome();
}

export async function applyKhetFolder(khetId, folderId) {
    const khet = khetController.getKhet(khetId);
    if (!khet) return;
    assignItemFolder(khet, folderId, currentOutlinerFolders());
    await persistSceneOrganization();
    host.refreshHud();
    host.refreshEditorChrome();
}

export async function createOutlinerFolder() {
    const parentId = getSelectedOutlinerFolderId();
    const name = await showPromptDialog({
        title: parentId ? 'New subfolder' : 'New folder',
        message: parentId ? 'Name this subfolder.' : 'Name this folder.',
        defaultValue: uniqueFolderName(currentOutlinerFolders(), 'Folder', parentId),
        confirmLabel: 'Create',
    });
    if (name == null) return;
    const created = createFolder(currentOutlinerFolders(), { name, parentId });
    if (!created.ok) return;
    setCachedOutlinerFolders(created.folders);
    await persistSceneOrganization();
    host.refreshEditorChrome();
}

export async function renameSelectedOutlinerFolder() {
    const folderId = getSelectedOutlinerFolderId();
    const folder = currentOutlinerFolders().find((entry) => entry.folderId === folderId);
    if (!folder) return;
    const name = await showPromptDialog({
        title: 'Rename folder',
        message: 'Choose a new folder name.',
        defaultValue: folder.name,
        confirmLabel: 'Rename',
    });
    if (name == null) return;
    await renameOutlinerFolder(folderId, name);
}

export async function renameOutlinerFolder(folderId, name) {
    const renamed = renameFolder(currentOutlinerFolders(), folderId, name);
    if (!renamed.ok) return;
    setCachedOutlinerFolders(renamed.folders);
    await persistSceneOrganization();
    host.refreshEditorChrome();
}

export async function deleteSelectedOutlinerFolder() {
    const folderId = getSelectedOutlinerFolderId();
    const folder = currentOutlinerFolders().find((entry) => entry.folderId === folderId);
    if (!folder) return;
    const confirmed = await showConfirmDialog({
        title: 'Delete folder',
        message: `Delete “${folder.name}”? Objects and subfolders inside it will move up. Scene objects stay in the world.`,
        confirmLabel: 'Delete folder',
        danger: true,
    });
    if (!confirmed) return;
    const result = deleteFolderSafely(currentOutlinerFolders(), folderId, khetController.khets);
    if (!result.ok) return;
    setCachedOutlinerFolders(result.folders);
    for (const khet of result.khets) {
        if (khet?.khetId && khetController.khets[khet.khetId]) {
            khetController.khets[khet.khetId].folderId = khet.folderId || '';
        }
    }
    await persistSceneOrganization();
    host.refreshHud();
    host.refreshEditorChrome();
}

export async function renameSelectedKhetFromOutliner() {
    if (!host.selectedKhetId) return;
    const khet = khetController.getKhet(host.selectedKhetId);
    if (!khet) return;
    const name = await showPromptDialog({
        title: 'Rename object',
        message: 'Choose a custom label for this object.',
        defaultValue: displayKhetLabel(khet),
        confirmLabel: 'Rename',
    });
    if (name == null) return;
    await applyKhetLabel(khet.khetId, name);
}
