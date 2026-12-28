/**
 * TransformControls drag and HUD pose persist for 3D Edit Mode.
 * Portal drags update the live plane, then save through portalRuntime.commitPortals()
 * so inspector commits and explicit Save cannot drift apart.
 */
import { khetController } from '../khet/controller.js';
import { refreshMaterialUv } from '../materials/applyMaterial.js';
import { persistSelectedLightPose, persistSelectedScreenPose } from './screenLightInspector.js';
import { portalRuntime } from '../runtime/portals.js';
import { screenRuntime } from '../runtime/screens.js';
import { worldLightRuntime } from '../runtime/worldLights.js';
import { editorHistory } from './history.js';

const noop = () => {};
let host = {
    selectedMesh: null,
    selectedKhetId: null,
    selectedPortalId: null,
    selectedScreenId: null,
    selectedLightId: null,
    orbit: null,
    boxHelper: null,
    dragBefore: null,
    setDragBefore: noop,
    markDirty: noop,
    meshToKhetPose: () => null,
    clonePose: (pose) => pose,
    writeHudPose: noop,
    screenPose: () => null,
    syncSelectedCollider: noop,
    recordTransform: noop,
    refreshHud: noop,
};

export function configureTransformDrag(nextHost) {
    host = nextHost;
}

export function onTransformMouseDown() {
    if (host.selectedScreenId && host.selectedMesh) {
        host.setDragBefore(screenRuntime.snapshot(host.selectedScreenId));
        return;
    }
    if (host.selectedPortalId && host.selectedMesh) {
        host.setDragBefore({
            position: [
                host.selectedMesh.position.x,
                host.selectedMesh.position.y,
                host.selectedMesh.position.z,
            ],
            rotation: [
                host.selectedMesh.rotation.x,
                host.selectedMesh.rotation.y,
                host.selectedMesh.rotation.z,
            ],
            scale: [1, 1, 1],
        });
        return;
    }
    if (host.selectedLightId) {
        host.setDragBefore(worldLightRuntime.snapshot(host.selectedLightId));
        return;
    }
    if (host.selectedMesh) host.setDragBefore(host.clonePose(host.meshToKhetPose(host.selectedMesh)));
}

export function persistSelectedPortalPose() {
    if (!host.selectedPortalId || !host.selectedMesh) return;
    portalRuntime.manager?.updatePortalPose(host.selectedPortalId, {
        position: [
            host.selectedMesh.position.x,
            host.selectedMesh.position.y,
            host.selectedMesh.position.z,
        ],
        rotation: [
            host.selectedMesh.rotation.x,
            host.selectedMesh.rotation.y,
            host.selectedMesh.rotation.z,
        ],
    }, { persist: false });
}

export async function commitSelectedPortalPose() {
    persistSelectedPortalPose();
    await portalRuntime.commitPortals();
}

export function onDraggingChanged(event) {
    if (host.orbit) host.orbit.enabled = !event.value;
    if (!event.value) {
        if (host.selectedPortalId) {
            commitSelectedPortalPose();
            host.markDirty();
            host.setDragBefore(null);
            host.refreshHud();
            return;
        }
        if (host.selectedLightId) {
            persistSelectedLightPose();
            host.markDirty();
            host.setDragBefore(null);
            host.refreshHud();
            return;
        }
        if (host.selectedScreenId) {
            persistSelectedScreenPose();
            const after = screenRuntime.snapshot(host.selectedScreenId);
            if (host.dragBefore && after) {
                editorHistory.push({
                    type: 'screen-transform',
                    screenId: host.selectedScreenId,
                    before: host.dragBefore,
                    after,
                });
            }
            screenRuntime.persist();
            host.markDirty();
            host.setDragBefore(null);
            host.refreshHud();
            return;
        }
        host.syncSelectedCollider();
        refreshMaterialUv(host.selectedMesh, khetController.getKhet(host.selectedKhetId));
        host.markDirty();
        if (host.selectedMesh && host.dragBefore) {
            host.recordTransform(host.selectedKhetId, host.dragBefore, host.meshToKhetPose(host.selectedMesh));
        }
        host.setDragBefore(null);
        host.refreshHud();
    }
}

export function onObjectChange() {
    if (host.boxHelper) host.boxHelper.update();
    if (host.selectedPortalId && host.selectedMesh) {
        host.writeHudPose({
            position: [
                host.selectedMesh.position.x,
                host.selectedMesh.position.y,
                host.selectedMesh.position.z,
            ],
            rotation: [
                host.selectedMesh.rotation.x,
                host.selectedMesh.rotation.y,
                host.selectedMesh.rotation.z,
            ],
            scale: [1, 1, 1],
        });
        return;
    }
    if (host.selectedScreenId && host.selectedMesh) {
        host.writeHudPose(host.screenPose({ group: host.selectedMesh }));
        return;
    }
    if (host.selectedLightId && host.selectedMesh) {
        host.writeHudPose({
            position: [
                host.selectedMesh.position.x,
                host.selectedMesh.position.y,
                host.selectedMesh.position.z,
            ],
            rotation: [
                host.selectedMesh.rotation.x,
                host.selectedMesh.rotation.y,
                host.selectedMesh.rotation.z,
            ],
            scale: [1, 1, 1],
        });
        return;
    }
    if (host.selectedMesh) {
        host.writeHudPose(host.meshToKhetPose(host.selectedMesh));
        refreshMaterialUv(host.selectedMesh, khetController.getKhet(host.selectedKhetId));
    }
}
