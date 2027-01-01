/**
 * Room-template spawn and quick-place helpers for the 3D Scene Editor.
 * Placement uses a camera-front pose; spawn history is recorded only while edit mode is active.
 */
import * as THREE from 'three';
import { viewerState } from '../runtime/sceneContext.js';
import { portalRuntime } from '../runtime/portals.js';
import { replicantRuntime } from '../entities/replicantApi.js';
import { renderQuickLibrary } from './outliner.js';
import { khetController } from '../khet/controller.js';

const noop = () => {};
let host = {
    active: false,
    orbit: null,
    pushHistory: noop,
    updateHistoryButtons: noop,
    selectPortal: noop,
    refreshEditorChrome: noop,
    refreshLoadedWorld: async () => {},
};

export function configureRoomActions(nextHost) {
    host = nextHost;
}

export function cameraFrontPose() {
    const camera = viewerState.camera;
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    const point = camera.position.clone().add(direction.multiplyScalar(4));
    return {
        position: [point.x, Math.max(0, point.y - 1.2), point.z],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
    };
}

export async function addDemoReplicant() {
    const spawned = replicantRuntime.spawnDemo();
    const status = document.getElementById('scene-editor-status');
    if (status) status.textContent = `Spawned ${spawned.name}`;
    host.refreshEditorChrome();
}

export async function addDemoPortals() {
    await portalRuntime.ensureModules();
    const placed = await portalRuntime.addDemoPortals();
    const status = document.getElementById('scene-editor-status');
    if (status) status.textContent = 'Added demo portal door, linked pair, and barrier pair';
    host.refreshEditorChrome();
    if (placed?.doors?.[0]) host.selectPortal(placed.doors[0].group);
}

export async function afterQuickPlace(placed) {
    if (!placed) return;
    await khetController.loadAllKhets();
    await host.refreshLoadedWorld();
    await renderQuickLibrary({
        onPlace: placeLibraryInFront,
        onPlaceStarter: placeStarterInFront,
        onSpawnTemplate: spawnTemplateInEditor,
    });
}

export async function spawnTemplateInEditor(templateId) {
    const status = document.getElementById('scene-quick-library-status')
        || document.getElementById('scene-editor-status');
    const originPose = cameraFrontPose();
    const origin = [originPose.position[0], 0, originPose.position[2]];
    const { spawnRoomTemplate, snapshotSpawnedKhets } = await import('../library/starter/spawnRoom.js');
    const { getRoomTemplate, roomTemplateViewPose: viewPose } = await import('../library/starter/roomTemplates.js');
    const result = await spawnRoomTemplate(templateId, {
        origin,
        onProgress: ({ text }) => {
            if (status) status.textContent = text || '';
        },
    });
    if (!result.ok) return;
    if (host.active && result.khets.length) {
        host.pushHistory({
            type: 'spawn',
            label: result.template?.name || templateId,
            khetIds: result.khets.map((khet) => khet.khetId),
            snapshots: snapshotSpawnedKhets(result.khets),
            lights: (result.lights || []).map((entry) => {
                const { group, ...meta } = entry;
                return meta;
            }),
        });
        host.updateHistoryButtons();
    }
    await afterQuickPlace(true);
    const template = result.template || getRoomTemplate(templateId);
    if (template) {
        const pose = viewPose(template, origin);
        if (viewerState.camera) {
            viewerState.camera.position.set(...pose.position);
            viewerState.camera.lookAt(...pose.target);
        }
        if (host.orbit) {
            host.orbit.target.set(...pose.target);
            host.orbit.update();
        }
    }
    const editorStatus = document.getElementById('scene-editor-status');
    if (editorStatus) editorStatus.textContent = result.message;
}

export async function placeLibraryInFront(entryId) {
    const { placeLibraryResource } = await import('../ui/libraryPlace.js');
    const status = document.getElementById('scene-quick-library-status');
    const placed = await placeLibraryResource(entryId, {
        pose: cameraFrontPose(),
        onMessage: (text) => {
            if (status) status.textContent = text || '';
        },
    });
    await afterQuickPlace(placed);
}

export async function placeStarterInFront(itemId) {
    const { placeStarterResource } = await import('../ui/libraryPlace.js');
    const status = document.getElementById('scene-quick-library-status');
    const placed = await placeStarterResource(itemId, {
        pose: cameraFrontPose(),
        onMessage: (text) => {
            if (status) status.textContent = text || '';
        },
    });
    await afterQuickPlace(placed);
}
