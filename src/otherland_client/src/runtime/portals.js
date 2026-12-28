/**
 * Unified Portal Plane System public facade.
 * Door and barrier modes share PortalPlane: render-target preview, range gating,
 * oblique clipping, and seamless pose teleport. Callers keep importing this module.
 */
import * as THREE from 'three';
import { loadTreehousePortals, saveTreehousePortals } from '../storage/treehouseStore.js';
import { isMobileExpired } from '../portals/directory.js';
import {
    DEFAULT_CLOSE_RANGE,
    DEFAULT_OPEN_RANGE,
    DEFAULT_PORTAL_HEIGHT,
    DEFAULT_PORTAL_WIDTH,
    PORTAL_OPEN_SPEED,
    PORTAL_RT_SIZE,
    normalizePortalDefinition,
    serializePortal,
    uid,
    vec3,
} from '../portals/definition.js';
import { PortalPlane } from '../portals/portalPlane.js';
import {
    applyPendingArrival,
    applyPlayerTeleportSync,
    handlePortalCross,
    handlePortalDoorEvent,
    maybeInteractPortal,
    readPlayerPoseSync,
} from '../portals/crossing.js';
import { mobileGunRuntime } from '../portals/mobileGunRuntime.js';
import {
    applyObliqueNearPlane,
    computeVirtualCameraTransform,
    createCrossingTracker,
    destinationClipPlaneCameraSpace,
    detectPortalCrossing,
    nextPortalOpenState,
    portalMatrixFromPose,
    transformPoseThroughPortal,
} from './portalMath.js';

export {
    DEFAULT_CLOSE_RANGE,
    DEFAULT_OPEN_RANGE,
    DEFAULT_PORTAL_HEIGHT,
    DEFAULT_PORTAL_WIDTH,
    PORTAL_OPEN_SPEED,
    PORTAL_RT_SIZE,
    normalizePortalDefinition,
    serializePortal,
};

const _playerPos = new THREE.Vector3();
const _prevPos = new THREE.Vector3();
const _portalPos = new THREE.Vector3();
const _virtualCam = new THREE.PerspectiveCamera();
const _clip = new THREE.Vector4();

export class PortalManager {
    constructor({
        renderer = null,
        scene = null,
        getCamera = null,
        storage = globalThis.localStorage,
        persist = true,
        onTeleport = null,
        now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
    } = {}) {
        this.renderer = renderer;
        this.scene = scene;
        this.getCamera = getCamera;
        this.storage = storage;
        this.persistEnabled = persist;
        this.onTeleport = onTeleport;
        this.now = now;
        this.portals = new Map();
        this.prevPlayerPos = null;
        this.crossingTracker = createCrossingTracker();
        this.pendingDoor = null;
        this.editorDebug = false;
        this.followHosts = null;
    }

    setEditorPreview(enabled) {
        this.editorDebug = Boolean(enabled);
        for (const portal of this.portals.values()) {
            portal.group.userData.editorPreview = this.editorDebug;
            portal.syncVisuals();
        }
    }

    followHostMeshes(findMesh) {
        if (typeof findMesh !== 'function') return;
        for (const portal of this.portals.values()) {
            const hostId = portal.definition.hostKhetId;
            if (!hostId) continue;
            const mesh = findMesh(hostId);
            if (!mesh) continue;
            portal.group.position.copy(mesh.position);
            portal.group.quaternion.copy(mesh.quaternion);
            portal.definition.position = [mesh.position.x, mesh.position.y, mesh.position.z];
            portal.definition.rotation = [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z];
            portal.group.updateMatrixWorld(true);
        }
    }

    attach({ renderer, scene, getCamera } = {}) {
        if (renderer) this.renderer = renderer;
        if (scene) this.scene = scene;
        if (getCamera) this.getCamera = getCamera;
        for (const portal of this.portals.values()) {
            if (this.scene && portal.group.parent !== this.scene) this.scene.add(portal.group);
        }
    }

    definitions() {
        return [...this.portals.values()].map((portal) => serializePortal(portal));
    }

    persist() {
        if (!this.persistEnabled) return;
        saveTreehousePortals(this.definitions().filter((item) => !item.mobile), this.storage);
    }

    load(definitions = loadTreehousePortals(this.storage)) {
        this.clear({ persist: false });
        for (const raw of definitions || []) this.addPortal(raw, { persist: false });
        return this.definitions();
    }

    addPortal(definition, { persist = true } = {}) {
        const portal = new PortalPlane(definition);
        portal.group.userData.editorPreview = Boolean(this.editorDebug);
        portal.group.visible = true;
        portal.syncVisuals();
        this.portals.set(portal.id, portal);
        if (this.scene) this.scene.add(portal.group);
        if (persist) this.persist();
        return portal;
    }

    addLinkedPair({
        mode = 'door',
        origin = [0, 1.2, 4],
        destination = [8, 1.2, -4],
        destinationRotation = [0, Math.PI, 0],
        destinationLabel = 'Linked realm',
        targetNodeId = null,
    } = {}) {
        const srcId = uid(mode);
        const dstId = uid(mode);
        const src = this.addPortal({
            id: srcId,
            mode,
            position: origin,
            rotation: [0, 0, 0],
            linkedPortalId: dstId,
            destinationLabel,
            targetNodeId,
        }, { persist: false });
        const dst = this.addPortal({
            id: dstId,
            mode,
            position: destination,
            rotation: destinationRotation,
            linkedPortalId: srcId,
            destinationLabel: mode === 'door' ? 'Return' : destinationLabel,
        }, { persist: false });
        this.persist();
        return [src, dst];
    }

    removePortal(id, { persist = true } = {}) {
        const portal = this.portals.get(id);
        if (!portal) return false;
        portal.dispose();
        this.portals.delete(id);
        if (persist) this.persist();
        return true;
    }

    getPortal(id) {
        return this.portals.get(id) || null;
    }

    selectableMeshes() {
        return [...this.portals.values()].map((portal) => portal.group);
    }

    findPortalRoot(object) {
        let current = object;
        while (current) {
            if (current.userData?.isPortal) return current;
            current = current.parent;
        }
        return null;
    }

    updatePortalPose(id, { position, rotation } = {}) {
        const portal = this.portals.get(id);
        if (!portal) return false;
        const next = {};
        if (position) next.position = vec3(position);
        if (rotation) next.rotation = vec3(rotation);
        portal.setDefinition(next);
        this.persist();
        return true;
    }

    clear({ persist = true } = {}) {
        for (const portal of this.portals.values()) portal.dispose();
        this.portals.clear();
        this.prevPlayerPos = null;
        this.crossingTracker.reset();
        if (persist) this.persist();
    }

    linkedPortal(portal) {
        if (portal.definition.linkedPortalId) {
            return this.portals.get(portal.definition.linkedPortalId) || null;
        }
        return null;
    }

    destinationMatrix(portal) {
        const linked = this.linkedPortal(portal);
        if (linked) return linked.matrixWorld();
        if (portal.definition.targetPose) {
            return portalMatrixFromPose(portal.definition.targetPose);
        }
        return portal.matrixWorld();
    }

    playerDistance(portal, playerPos) {
        _portalPos.setFromMatrixPosition(portal.matrixWorld());
        return _playerPos.copy(playerPos).distanceTo(_portalPos);
    }

    update(playerPos, delta = 0.016) {
        if (!playerPos) return [];
        _playerPos.set(playerPos.x || 0, playerPos.y || 0, playerPos.z || 0);
        const events = [];
        const now = this.now();

        for (const portal of this.portals.values()) {
            const distance = this.playerDistance(portal, _playerPos);
            const shouldOpen = nextPortalOpenState({
                currentlyOpen: portal.open,
                distance,
                openRange: portal.definition.openRange,
                closeRange: portal.definition.closeRange,
            });
            if (shouldOpen && !portal.open) {
                portal.open = true;
                portal.activatePreview();
            } else if (!shouldOpen && portal.open) {
                portal.open = false;
                portal.deactivatePreview();
            }

            const targetAmount = portal.open ? 1 : 0;
            if (portal.openAmount < targetAmount) {
                portal.openAmount = Math.min(1, portal.openAmount + PORTAL_OPEN_SPEED * delta);
            } else if (portal.openAmount > targetAmount) {
                portal.openAmount = Math.max(0, portal.openAmount - PORTAL_OPEN_SPEED * delta);
            }
            portal.syncVisuals();
            portal.updateMobileFx(now, delta);
        }
        for (const portal of [...this.portals.values()]) {
            if (isMobileExpired(portal, this.now())) {
                this.removePortal(portal.id);
                events.push({ type: 'expired', portal });
            }
        }

        if (this.prevPlayerPos) {
            _prevPos.copy(this.prevPlayerPos);
            for (const portal of this.portals.values()) {
                if (!portal.open) continue;
                const crossing = detectPortalCrossing(
                    _prevPos,
                    _playerPos,
                    portal.matrixWorld(),
                    portal.definition.width,
                    portal.definition.height,
                );
                if (!this.crossingTracker.consider(portal.id, crossing, now)) continue;
                events.push({ type: 'cross', portal, crossing });
            }
        }

        this.prevPlayerPos = _playerPos.clone();
        return events;
    }

    applyCrossing(portal, pose) {
        const destMatrix = this.destinationMatrix(portal);
        const transformed = transformPoseThroughPortal(
            pose.position,
            pose.quaternion,
            portal.matrixWorld(),
            destMatrix,
            pose.velocity || null,
        );
        const dest = this.linkedPortal(portal);
        if (dest) {
            const local = transformed.position.clone().applyMatrix4(dest.matrixWorld().clone().invert());
            this.crossingTracker.noteArrival(dest.id, Math.sign(local.z) || 1, this.now());
        }
        this.prevPlayerPos = transformed.position.clone();
        if (typeof this.onTeleport === 'function') this.onTeleport(transformed, portal);
        return transformed;
    }

    hidePortalWindows(hidden) {
        const previous = [];
        for (const portal of this.portals.values()) {
            previous.push([portal.windowMesh, portal.windowMesh?.visible]);
            if (portal.windowMesh) portal.windowMesh.visible = hidden ? false : portal.windowMesh.visible;
            if (hidden && portal.doorMesh) portal.doorMesh.visible = false;
        }
        return previous;
    }

    restorePortalWindows(previous) {
        for (const [mesh, visible] of previous) {
            if (mesh) mesh.visible = visible;
        }
        for (const portal of this.portals.values()) portal.syncVisuals();
    }

    renderActivePortals({ renderer = this.renderer, scene = this.scene, camera = this.getCamera?.() } = {}) {
        if (!renderer || !scene || !camera) return 0;
        if (renderer.xr?.isPresenting) return 0;
        if (typeof renderer.render !== 'function' || typeof renderer.setRenderTarget !== 'function') return 0;

        camera.updateMatrixWorld?.(true);
        let rendered = 0;
        const currentTarget = renderer.getRenderTarget?.() || null;

        for (const portal of this.portals.values()) {
            if (!portal.open || !portal.previewActive) continue;
            const target = portal.ensureRenderTarget(renderer);
            const dstMatrix = this.destinationMatrix(portal);
            const virtualMatrix = computeVirtualCameraTransform(
                camera.matrixWorld,
                portal.matrixWorld(),
                dstMatrix,
            );

            _virtualCam.projectionMatrix.copy(camera.projectionMatrix);
            _virtualCam.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
            _virtualCam.matrixWorld.copy(virtualMatrix);
            _virtualCam.matrixWorldInverse.copy(virtualMatrix).invert();
            _virtualCam.matrixWorldAutoUpdate = false;
            _clip.copy(destinationClipPlaneCameraSpace(dstMatrix, virtualMatrix));
            applyObliqueNearPlane(_virtualCam.projectionMatrix, _clip);
            _virtualCam.projectionMatrixInverse.copy(_virtualCam.projectionMatrix).invert();

            const hidden = this.hidePortalWindows(true);
            renderer.setRenderTarget(target);
            renderer.clear?.();
            if (portal.previewScene) {
                renderer.render(portal.previewScene, _virtualCam);
            } else {
                renderer.render(scene, _virtualCam);
            }
            this.restorePortalWindows(hidden);
            rendered += 1;
        }

        renderer.setRenderTarget(currentTarget);
        return rendered;
    }

    async handleDoorEvent(portal, options = {}) {
        return handlePortalDoorEvent(this, portal, this.doorRuntime || portalRuntime, options);
    }

    dispose() {
        this.clear({ persist: false });
    }
}

async function runtimeModules() {
    const [{ viewerState }, { avatarState }, { lookState }, { nodeSettings }] = await Promise.all([
        import('./sceneContext.js'),
        import('../avatars/avatar.js'),
        import('./cameraController.js'),
        import('./nodeState.js'),
    ]);
    return { viewerState, avatarState, lookState, nodeSettings };
}

export const portalRuntime = {
    manager: null,
    modules: null,
    crossingBusy: false,
    pendingArrival: null,

    async ensureModules() {
        if (!this.modules) this.modules = await runtimeModules();
        return this.modules;
    },

    ensure() {
        if (!this.manager) {
            this.manager = new PortalManager({
                persist: true,
                onTeleport: (transformed) => {
                    if (this.modules) applyPlayerTeleportSync(transformed, this.modules);
                },
            });
        }
        const viewerState = this.modules?.viewerState;
        const nodeSettings = this.modules?.nodeSettings;
        if (nodeSettings) this.manager.persistEnabled = nodeSettings.nodeType === 0;
        // Door travel writes pendingArrival on this runtime so the destination world can spawn at the exit portal.
        this.manager.doorRuntime = this;
        if (viewerState) {
            this.manager.attach({
                renderer: viewerState.renderer,
                scene: viewerState.scene,
                getCamera: () => {
                    if (viewerState.renderer?.xr?.isPresenting) {
                        return viewerState.renderer.xr.getCamera(viewerState.camera);
                    }
                    return viewerState.camera;
                },
            });
        }
        return this.manager;
    },
    async syncWorld() {
        const modules = await this.ensureModules();
        const manager = this.ensure();
        const { loadPortalsForNode } = await import('../portals/persist.js');
        const { online } = await import('../network/peermesh.js');
        const list = await loadPortalsForNode({
            nodeType: modules.nodeSettings.nodeType,
            peerPortals: online.portals || [],
            getActor: async () => {
                const { getUserNodeActor } = await import('../nodes/nodeManager.js');
                return getUserNodeActor();
            },
        });
        manager.load(list);
        this.bindLiveInput();
        await this.applyPendingArrival();
        return manager;
    },


    async applyPendingArrival() {
        return applyPendingArrival(this);
    },

    async commitPortals() {
        const modules = await this.ensureModules();
        const manager = this.ensure();
        const { persistPortalsForNode } = await import('../portals/persist.js');
        await persistPortalsForNode(manager.definitions(), {
            nodeType: modules.nodeSettings.nodeType,
            canBuild: modules.nodeSettings.canBuild,
            getActor: async () => {
                const { getUserNodeActor } = await import('../nodes/nodeManager.js');
                return getUserNodeActor();
            },
        });
        const { online } = await import('../network/peermesh.js');
        online?.send?.('portallist', manager.definitions().filter((item) => !item.mobile));
    },

    async retargetPortal(portalId, entry) {
        const modules = await this.ensureModules();
        const { canRedialPortal } = await import('../portals/directory.js');
        const manager = this.ensure();
        const portal = manager.getPortal(portalId);
        if (!portal || !entry?.id) return false;
        if (!canRedialPortal({
            destinationMode: portal.definition.destinationMode,
            canInteract: modules.nodeSettings.canInteract,
        })) {
            const hint = document.getElementById('interactionHint');
            if (hint) {
                hint.textContent = 'Guests can look through portals, but cannot re-dial them.';
                hint.classList.add('is-visible');
            }
            return false;
        }
        portal.setDefinition({
            targetNodeId: entry.id,
            destinationLabel: entry.name || entry.id,
            linkedPortalId: null,
        });
        await this.commitPortals();
        const { online } = await import('../network/peermesh.js');
        online?.send?.('portal-retarget', {
            portalId,
            targetNodeId: entry.id,
            destinationLabel: entry.name || entry.id,
        });
        return true;
    },

    async openDialer(portalId) {
        const { openPortalDialer } = await import('../portals/dialer.js');
        const entry = await openPortalDialer({ title: 'Portal Dialer' });
        if (!entry) return false;
        return this.retargetPortal(portalId, entry);
    },

    applyRemotePortals(list = []) {
        const manager = this.ensure();
        const mobile = manager.definitions().filter((item) => item.mobile);
        manager.load([...(Array.isArray(list) ? list : []), ...mobile]);
    },

    applyRemoteRetarget(message = {}) {
        const portal = this.ensure().getPortal(message.portalId);
        if (!portal) return;
        portal.setDefinition({
            targetNodeId: message.targetNodeId,
            destinationLabel: message.destinationLabel || message.targetNodeId,
            linkedPortalId: null,
        });
    },

    updateFromViewer(delta) {
        if (!this.modules?.viewerState?.scene || !this.modules?.viewerState?.camera) {
            this.ensureModules().then(() => this.ensure());
            return [];
        }
        const manager = this.ensure();
        manager.followHostMeshes((khetId) => {
            const scene = this.modules.viewerState.scene;
            let found = null;
            scene?.traverse?.((obj) => {
                if (!found && obj?.userData?.khetId === khetId) found = obj;
            });
            return found;
        });
        if (this.gun().equipped) this.syncGunVisuals();
        const pose = readPlayerPoseSync(this.modules.viewerState, this.modules.avatarState);
        const events = manager.update(pose.position, delta);
        for (const event of events) {
            if (event.type === 'expired') {
                import('../network/peermesh.js').then(({ online }) => {
                    online?.send?.('mobile-portal', { action: 'despawn', portalId: event.portal.id });
                }).catch(() => {});
            }
        }
        if (!this.crossingBusy) {
            for (const event of events) {
                if (event.type === 'cross') this.handleCross(event.portal, pose);
            }
            this.maybeInteract(pose);
        }
        return events;
    },

    maybeInteract(pose) {
        maybeInteractPortal(this, pose);
    },

    async handleCross(portal, pose) {
        return handlePortalCross(this, portal, pose);
    },

    renderBeforeMainPass() {
        if (!this.manager) return 0;
        const xrPresenting = Boolean(this.modules?.viewerState?.renderer?.xr?.isPresenting);
        if (xrPresenting) return 0;
        return this.manager.renderActivePortals();
    },

    async addDemoPortals() {
        const modules = await this.ensureModules();
        const manager = this.ensure();
        const camera = modules.viewerState.camera;
        const origin = camera
            ? [camera.position.x, 1.2, camera.position.z + 4]
            : [0, 1.2, 4];
        const doors = manager.addLinkedPair({
            mode: 'door',
            origin,
            destination: [origin[0] + 10, 1.2, origin[2] - 8],
            destinationLabel: 'TreeHouse door',
        });
        const barriers = manager.addLinkedPair({
            mode: 'barrier',
            origin: [origin[0] - 4, 1.2, origin[2]],
            destination: [origin[0] - 4, 1.2, origin[2] - 12],
            destinationLabel: 'Inner realm',
        });
        const nodeDoor = manager.addPortal({
            mode: 'door',
            position: [origin[0] + 4, 1.2, origin[2]],
            destinationLabel: 'Demo Node',
            targetNodeId: modules.nodeSettings.userOwnedNodes?.[0]?.canisterId || 'demo-node',
        });
        return { doors, barriers, nodeDoor };
    },
};

Object.assign(portalRuntime, mobileGunRuntime);
