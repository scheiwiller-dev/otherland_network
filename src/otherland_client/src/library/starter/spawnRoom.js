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
    findTemplatePieceIndex,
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

/**
 * Count placed scene objects.
 * @param {Array} khets
 * @returns {*}
 */
export function countPlacedSceneObjects(khets = khetController.khets) {
    return Object.values(khets || {}).filter((khet) => khet && khet.khetType !== 'Avatar').length;
}

/**
 * Confirm room spawn if occupied.
 * @param {object} options Fields: occupiedCount, templateName.
 * @returns {Promise<void>}
 */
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

/**
 * Spawn room template.
 * @param {string} templateId
 * @param {object} options Fields: origin, onProgress, skipConfirm.
 * @returns {Promise<void>}
 */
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
        const { getUserNodeActor } = await import('../../nodes/nodeManager.js');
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

    const instanceGroup = roomInstanceGroup(template, roomFolderId);
    const lights = await placeTemplateLights(template, origin, instanceGroup);
    associateSpawnedRoomLights(placed, lights);
    persistSpawnedKhetExtras(placed);
    const interactions = await placeTemplateInteractions(template, placed);
    const message = `Spawned ${template.name} (${placed.length} pieces).`;
    report(onProgress, message, pieces.length, pieces.length);
    return { ok: true, cancelled: false, khets: placed, lights, interactions, message, template };
}

const LIGHT_FIXTURE_IDS = new Set([
    'furniture-lamp-post',
    'furniture-lantern',
    'ceiling-light',
]);

function roomInstanceGroup(template, folderId = '') {
    const raw = String(folderId || `${template?.id || 'room'}-${Date.now().toString(36)}`);
    return raw.slice(0, 40);
}

function cloneAction(action = {}) {
    return {
        ...action,
        payload: action.payload && typeof action.payload === 'object' ? { ...action.payload } : action.payload,
    };
}

function resolveBindingTargetIndex(binding, template) {
    if (Number.isInteger(binding?.targetPieceIndex) && binding.targetPieceIndex >= 0) {
        return binding.targetPieceIndex;
    }
    const key = binding?.targetPieceKey || binding?.point?.action?.targetPieceKey || '';
    return findTemplatePieceIndex(template, { pieceKey: key });
}

/** Resolve symbolic room-template emit targets onto this spawn's khet ids. */
export function resolveSpawnedInteractionBindings(template, placed = []) {
    const bindings = templateInteractionBindings(template);
    return bindings.map((binding) => {
        const source = placed[binding.index];
        const point = {
            ...(binding.point || {}),
            action: cloneAction(binding.point?.action),
        };
        if (point.action?.kind === 'emit') {
            const targetIndex = resolveBindingTargetIndex(binding, template);
            const target = targetIndex >= 0 ? placed[targetIndex] : null;
            point.action.targetKhetId = target?.khetId || '';
            const linked = Array.isArray(target?.linkedLightIds) ? target.linkedLightIds.filter(Boolean) : [];
            if (linked.length) {
                point.action.payload = {
                    ...(point.action.payload && typeof point.action.payload === 'object' ? point.action.payload : {}),
                    lightIds: [...linked],
                    linkLight: point.action.payload?.linkLight !== false,
                };
            }
            delete point.action.targetPieceKey;
            delete point.action.targetPieceIndex;
        }
        return {
            ...binding,
            khetId: source?.khetId || '',
            targetKhetId: point.action?.targetKhetId || '',
            point,
        };
    }).filter((binding) => binding.khetId);
}

/**
 * Associate spawned room lights.
 * @param {*} placed
 * @param {Array} lights
 * @returns {*}
 */
export function associateSpawnedRoomLights(placed = [], lights = []) {
    for (const khet of placed) {
        if (LIGHT_FIXTURE_IDS.has(khet?.starterId)) khet.linkedLightIds = [];
    }
    for (const light of lights || []) {
        if (!light?.lightId || !Array.isArray(light.position)) continue;
        let best = null;
        let bestDist = Infinity;
        for (const khet of placed) {
            if (!LIGHT_FIXTURE_IDS.has(khet?.starterId) || !Array.isArray(khet.position)) continue;
            const dist = Math.hypot(
                (khet.position[0] || 0) - (light.position[0] || 0),
                (khet.position[1] || 0) - (light.position[1] || 0),
                (khet.position[2] || 0) - (light.position[2] || 0),
            );
            if (dist < bestDist) {
                best = khet;
                bestDist = dist;
            }
        }
        if (best && bestDist <= 3) {
            best.linkedLightIds = [...(best.linkedLightIds || []), light.lightId];
        }
    }
    return placed;
}

function persistSpawnedKhetExtras(placed = []) {
    if (nodeSettings.nodeType !== 0) return;
    for (const khet of placed) {
        if (!khet?.khetId) continue;
        nodeSettings.localKhets[khet.khetId] = {
            ...(nodeSettings.localKhets[khet.khetId] || {}),
            label: khet.label,
            folderId: khet.folderId,
            starterId: khet.starterId,
            name: khet.name || khet.label,
            linkedLightIds: [...(khet.linkedLightIds || [])],
            interactionPoints: [...(khet.interactionPoints || [])],
        };
    }
    nodeSettings.saveLocalKhets?.();
}

async function persistSpawnedInteractions() {
    try {
        const { persistInteractions } = await import('../../runtime/interactions.js');
        await persistInteractions();
    } catch (error) {
        log.debug('Could not persist room interaction points:', error);
    }
}

async function dropInteractionsForKhets(khetIds = []) {
    const ids = new Set((khetIds || []).filter(Boolean));
    if (!ids.size) return;
    try {
        const { interactionRuntime } = await import('../../runtime/interactions.js');
        for (const point of interactionRuntime.definitions()) {
            if (ids.has(point.khetId)) interactionRuntime.removePoint(point.id);
        }
        await persistSpawnedInteractions();
    } catch (error) {
        log.debug('Could not remove room interaction points:', error);
    }
}

async function restoreInteractionsFromSnapshots(snapshots = []) {
    try {
        const { interactionRuntime } = await import('../../runtime/interactions.js');
        for (const snapshot of snapshots) {
            if (!snapshot?.khetId) continue;
            for (const point of snapshot.interactionPoints || []) {
                interactionRuntime.setPoint({ ...point, khetId: snapshot.khetId });
            }
        }
        await persistSpawnedInteractions();
    } catch (error) {
        log.debug('Could not restore room interaction points:', error);
    }
}

async function placeTemplateInteractions(template, placed = []) {
    const bindings = resolveSpawnedInteractionBindings(template, placed);
    if (!bindings.length) return [];
    try {
        const { interactionRuntime } = await import('../../runtime/interactions.js');
        const created = [];
        const byKhet = new Map();
        for (const binding of bindings) {
            const point = interactionRuntime.addPoint(binding.khetId, binding.point);
            if (!point) continue;
            created.push(point);
            const list = byKhet.get(binding.khetId) || [];
            list.push(point);
            byKhet.set(binding.khetId, list);
        }
        for (const khet of placed) {
            if (!khet?.khetId) continue;
            khet.interactionPoints = byKhet.get(khet.khetId) || [];
        }
        persistSpawnedKhetExtras(placed);
        await persistSpawnedInteractions();
        return created;
    } catch (error) {
        log.debug('Could not place room template interactions:', error);
        return [];
    }
}

async function placeTemplateLights(template, origin = [0, 0, 0], group = '') {
    const lights = offsetTemplateLights(template?.lights || [], origin);
    if (!lights.length) return [];
    try {
        const { worldLightRuntime } = await import('../../runtime/worldLights.js');
        worldLightRuntime.ensure();
        const placed = [];
        const stamp = Date.now().toString(36);
        lights.forEach((item, index) => {
            const lightId = `${template.id}-light-${index + 1}-${stamp}-${Math.random().toString(36).slice(2, 6)}`;
            const created = worldLightRuntime.manager.addLight({
                ...item,
                lightId,
                group: group || template.id,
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

/**
 * Restore spawned khets.
 * @param {Array} snapshots
 * @returns {Promise<*>}
 * Side effect: Reads or writes IndexedDB.
 */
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
    await restoreInteractionsFromSnapshots(snapshots);
    persistSpawnedKhetExtras(restored);
    return restored;
}

/**
 * Remove spawned khets.
 * @param {Array} khetIds
 * @returns {Promise<void>}
 */
export async function removeSpawnedKhets(khetIds = []) {
    for (const khetId of khetIds) {
        if (!khetId) continue;
        await khetController.removeEntry(khetId);
    }
    await dropInteractionsForKhets(khetIds);
}

/**
 * Snapshot spawned khets.
 * @param {Array} khets
 * @returns {*}
 */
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
        linkedLightIds: [...(khet.linkedLightIds || [])],
    }));
}
