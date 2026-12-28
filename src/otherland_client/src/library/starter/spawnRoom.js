/**
 * Spawn a starter room template through the existing Starter Kit placement
 * pipeline. Repeated walls/floors reuse deterministic GLB bytes so canister
 * hash deduplication avoids re-uploading the same mesh.
 */
import { nodeSettings } from '../../runtime/nodeState.js';
import { khetController } from '../../khet/controller.js';
import { serializeMaterialToTextures } from '../../materials/materialConfig.js';
import { placementUnavailableMessage } from '../placement.js';
import { getStarterGlb } from './export.js';
import {
    getRoomTemplate,
    materialConfigForPiece,
    offsetTemplateLights,
    offsetTemplatePieces,
    templateInteractionBindings,
} from './roomTemplates.js';
import { showPickerDialog } from '../../ui/dialogs.js';
import { createLogger } from '../../utils/logger.js';
import { labelRoomPieces } from '../../khet/label.js';
import { createFolder, uniqueFolderName } from '../../editor/outlinerFolders.js';
import {
    currentOutlinerFolders,
    persistOutlinerWorld,
    setCachedOutlinerFolders,
} from '../../editor/outlinerPersist.js';

const log = createLogger('library/starter/spawnRoom');

export function countPlacedSceneObjects(khets = khetController.khets) {
    return Object.values(khets || {}).filter((khet) => khet && khet.khetType !== 'Avatar').length;
}

export async function confirmRoomSpawnIfOccupied({
    occupiedCount = countPlacedSceneObjects(),
    templateName = 'this room',
} = {}) {
    if (!occupiedCount) return 'add';
    const choice = await showPickerDialog({
        title: 'Spawn room template',
        message: `This space already has ${occupiedCount} placed object${occupiedCount === 1 ? '' : 's'}. Spawn ${templateName} alongside them? Existing work stays in place.`,
        choices: [
            { id: 'add', label: 'Add alongside existing' },
        ],
        cancelLabel: 'Cancel',
    });
    return choice === 'add' ? 'add' : 'cancel';
}

function report(onProgress, text, current, total) {
    if (typeof onProgress === 'function') onProgress({ text, current, total });
}

export async function spawnRoomTemplate(templateId, {
    origin = [0, 0, 0],
    onProgress,
    skipConfirm = false,
} = {}) {
    const unavailable = placementUnavailableMessage(nodeSettings.nodeType, { canBuild: nodeSettings.canBuild });
    if (unavailable) {
        report(onProgress, unavailable, 0, 0);
        return { ok: false, cancelled: false, khets: [], message: unavailable };
    }

    const template = getRoomTemplate(templateId);
    if (!template) {
        const message = 'Choose a room template to spawn.';
        report(onProgress, message, 0, 0);
        return { ok: false, cancelled: false, khets: [], message };
    }

    try {
        await khetController.loadAllKhets();
    } catch (error) {
        log.debug('Could not refresh khets before room spawn:', error);
    }

    if (!skipConfirm) {
        const decision = await confirmRoomSpawnIfOccupied({
            occupiedCount: countPlacedSceneObjects(),
            templateName: template.name,
        });
        if (decision !== 'add') {
            report(onProgress, 'Room spawn cancelled.', 0, 0);
            return { ok: false, cancelled: true, khets: [], message: 'Room spawn cancelled.' };
        }
    }

    const pieces = labelRoomPieces(offsetTemplatePieces(template.pieces, origin));
    const placed = [];
    const { placeStarterResource } = await import('../../ui/libraryPlace.js');
    const folderName = uniqueFolderName(currentOutlinerFolders(), template.name);
    const createdFolder = createFolder(currentOutlinerFolders(), { name: folderName });
    const roomFolderId = createdFolder.ok ? createdFolder.folder.folderId : '';
    if (createdFolder.ok) setCachedOutlinerFolders(createdFolder.folders);

    for (let index = 0; index < pieces.length; index += 1) {
        const item = pieces[index];
        report(
            onProgress,
            `Spawning ${template.name}: ${index + 1} / ${pieces.length}`,
            index + 1,
            pieces.length,
        );
        const config = materialConfigForPiece(item);
        const textures = config ? serializeMaterialToTextures(config, null) : [];
        let record;
        try {
            record = await getStarterGlb(item.starterId);
        } catch (error) {
            log.error('Room template GLB failed:', error);
            const message = error?.message || `Could not prepare ${item.starterId}.`;
            report(onProgress, message, index, pieces.length);
            return { ok: false, cancelled: false, khets: placed, message };
        }
        const khet = await placeStarterResource(item.starterId, {
            pose: {
                position: item.position,
                rotation: item.rotation,
                scale: item.scale,
            },
            textures,
            label: item.label || record.name,
            folderId: roomFolderId,
            onMessage: () => {},
        });
        if (!khet) {
            const message = `Could not place ${record.name} while spawning ${template.name}.`;
            report(onProgress, message, index, pieces.length);
            return { ok: false, cancelled: false, khets: placed, message };
        }
        khet.label = item.label || record.name;
        khet.folderId = roomFolderId;
        khet.starterId = item.starterId;
        placed.push(khet);
    }

    try {
        const { getUserNodeActor } = await import('../../nodeManager.js');
        await persistOutlinerWorld(khetController.khets, currentOutlinerFolders(), {
            getActor: async () => getUserNodeActor(),
        });
        if (nodeSettings.nodeType === 0) {
            for (const khet of placed) {
                nodeSettings.localKhets[khet.khetId] = {
                    ...(nodeSettings.localKhets[khet.khetId] || {}),
                    label: khet.label,
                    folderId: khet.folderId,
                    starterId: khet.starterId,
                    name: khet.name || khet.label,
                };
            }
            nodeSettings.saveLocalKhets?.();
        }
    } catch (error) {
        log.debug('Could not persist room folder and labels:', error);
    }

    const lights = await placeTemplateLights(template, origin);
    await placeTemplateInteractions(template, placed);
    const message = `Spawned ${template.name} (${placed.length} pieces).`;
    report(onProgress, message, pieces.length, pieces.length);
    return { ok: true, cancelled: false, khets: placed, lights, message, template };
}

async function placeTemplateInteractions(template, placed = []) {
    const bindings = templateInteractionBindings(template);
    if (!bindings.length) return [];
    try {
        const { interactionRuntime, persistInteractions } = await import('../../runtime/interactions.js');
        const created = [];
        for (const binding of bindings) {
            const khet = placed[binding.index];
            if (!khet?.khetId) continue;
            const point = interactionRuntime.addPoint(khet.khetId, binding.point);
            if (point) created.push(point);
        }
        await persistInteractions();
        return created;
    } catch (error) {
        log.debug('Could not place room template interactions:', error);
        return [];
    }
}

async function placeTemplateLights(template, origin = [0, 0, 0]) {
    const lights = offsetTemplateLights(template?.lights || [], origin);
    if (!lights.length) return [];
    try {
        const { worldLightRuntime } = await import('../../runtime/worldLights.js');
        worldLightRuntime.ensure();
        const placed = [];
        lights.forEach((item, index) => {
            const lightId = `${template.id}-light-${index + 1}-${Date.now().toString(36)}`;
            const created = worldLightRuntime.manager.addLight({
                ...item,
                lightId,
                group: template.id,
            });
            if (created) placed.push(created);
        });
        await worldLightRuntime.persist();
        return placed;
    } catch (error) {
        log.debug('Could not place room template lights:', error);
        return [];
    }
}

export async function restoreSpawnedKhets(snapshots = []) {
    const restored = [];
    for (const snapshot of snapshots) {
        if (!snapshot?.khetId || !snapshot.gltfData) continue;
        const khet = { ...snapshot };
        if (nodeSettings.nodeType === 0) {
            const { saveToCache } = await import('../../storage/idbCache.js');
            const { saveTreehouseKhet } = await import('../../khet/placeLocal.js');
            await saveTreehouseKhet(khet, { saveToCache, nodeSettings, khetController });
        } else if (nodeSettings.nodeType === 2 || (nodeSettings.nodeType === 3 && nodeSettings.canBuild)) {
            const { uploadKhet } = await import('../../khet/upload.js');
            await uploadKhet(khet);
            khetController.khets[khet.khetId] = khet;
        }
        restored.push(khet);
    }
    return restored;
}

export async function removeSpawnedKhets(khetIds = []) {
    for (const khetId of khetIds) {
        if (!khetId) continue;
        await khetController.removeEntry(khetId);
    }
}

export function snapshotSpawnedKhets(khets = []) {
    return (khets || []).map((khet) => ({
        khetId: khet.khetId,
        khetType: khet.khetType,
        gltfData: khet.gltfData,
        hash: khet.hash,
        position: [...(khet.position || [0, 0, 0])],
        rotation: [...(khet.rotation || [0, 0, 0])],
        scale: [...(khet.scale || [1, 1, 1])],
        originalSize: [...(khet.originalSize || [0, 0, 0])],
        textures: khet.textures,
        colliderMode: khet.colliderMode,
        name: khet.name,
        label: khet.label,
        folderId: khet.folderId,
        starterId: khet.starterId,
        gltfDataSize: khet.gltfDataSize,
        gltfDataRef: khet.gltfDataRef,
        animations: khet.animations,
        code: khet.code,
        supportedInteractions: khet.supportedInteractions,
        interactionPoints: khet.interactionPoints,
    }));
}
