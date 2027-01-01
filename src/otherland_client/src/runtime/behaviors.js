/**
 * Live interactive behaviors for placed khets.
 * Shared door/switch state syncs over PeerJS; metadata stays tiny.
 */
import * as THREE from 'three';
import { viewerState, sceneObjects } from './sceneContext.js';
import { avatarState } from '../avatars/avatar.js';
import { nodeSettings } from './nodeState.js';
import {
    normalizeBehavior,
    serializeBehaviorList,
} from '../behaviors/definition.js';
import { worldLightRuntime } from './worldLights.js';

const INTERACT_DISTANCE = 3.2;
const worldPositionScratch = new THREE.Vector3();

function worldPositionOf(object) {
    if (!object) return null;
    if (typeof object.getWorldPosition === 'function') {
        object.updateMatrixWorld?.(true);
        object.getWorldPosition(worldPositionScratch);
        return worldPositionScratch;
    }
    const position = object.position;
    if (!position) return null;
    if (typeof position.distanceTo === 'function') return position;
    return worldPositionScratch.set(position.x || 0, position.y || 0, position.z || 0);
}

function playerWorldPosition() {
    return worldPositionOf(avatarState.avatarMesh)
        || worldPositionOf(viewerState.playerRig)
        || worldPositionOf(viewerState.camera)
        || null;
}

function showToast(message) {
    import('../ui/actionHints.js').then(({ showActionToast }) => {
        showActionToast(message);
    }).catch(() => {});
}

function findKhetMesh(khetId) {
    return sceneObjects.find((obj) => obj?.userData?.khetId === khetId) || null;
}

function setDoorColliderEnabled(mesh, enabled) {
    const body = mesh?.userData?.body;
    const world = viewerState.world;
    if (!body || !world) return;
    const handle = body.userData?.colliderHandle;
    const collider = handle != null ? world.getCollider?.(handle) : null;
    if (collider?.setEnabled) collider.setEnabled(Boolean(enabled));
}

class BehaviorRuntime {
    constructor() {
        this.behaviors = new Map();
        this.states = new Map();
        this.anims = new Map();
        this.seatedKhetId = null;
        this.stepArmed = new Set();
        this.bound = false;
    }

    definitions() {
        return [...this.behaviors.values()].map((item) => ({ ...item }));
    }

    get(khetId) {
        return this.behaviors.get(khetId) || normalizeBehavior({ khetId, type: 'none' });
    }

    replaceAll(list) {
        this.behaviors.clear();
        for (const item of serializeBehaviorList(list)) {
            this.behaviors.set(item.khetId, item);
            if (!this.states.has(item.khetId)) {
                this.states.set(item.khetId, { open: false, on: true });
            }
        }
        this.applyAllVisuals();
    }

    setBehavior(input) {
        const behavior = normalizeBehavior(input);
        if (!behavior.khetId) return null;
        if (behavior.type === 'none') this.behaviors.delete(behavior.khetId);
        else this.behaviors.set(behavior.khetId, behavior);
        if (!this.states.has(behavior.khetId)) {
            this.states.set(behavior.khetId, { open: false, on: true });
        }
        this.applyVisual(behavior.khetId);
        return behavior;
    }

    snapshotStates() {
        return [...this.states.entries()].map(([khetId, state]) => ({ khetId, ...state }));
    }

    applyStates(list = []) {
        for (const item of Array.isArray(list) ? list : []) {
            if (!item?.khetId) continue;
            this.states.set(item.khetId, {
                open: Boolean(item.open),
                on: item.on !== false,
            });
            this.applyVisual(item.khetId);
        }
    }

    resetToAuthoredDefaults() {
        for (const khetId of this.behaviors.keys()) {
            this.states.set(khetId, { open: false, on: true });
            this.applyVisual(khetId);
        }
        this.seatedKhetId = null;
        return this.snapshotStates();
    }

    canTrigger(behavior) {
        if (!behavior || behavior.type === 'none') return false;
        if (behavior.type === 'info_sign') return true;
        return nodeSettings.canInteract !== false;
    }

    async trigger(khetId, { source = 'click' } = {}) {
        const behavior = this.behaviors.get(khetId);
        if (!behavior) return false;
        if (!this.canTrigger(behavior)) {
            showToast('Guests can look, but cannot change this world.');
            return false;
        }
        if (behavior.type === 'door') return this.toggleDoor(behavior);
        if (behavior.type === 'light_switch') return this.toggleSwitch(behavior);
        if (behavior.type === 'seat') return this.sit(behavior);
        if (behavior.type === 'teleport_pad') return this.teleport(behavior);
        if (behavior.type === 'info_sign') return this.showSign(behavior);
        return source;
    }

    toggleDoor(behavior) {
        const state = this.states.get(behavior.khetId) || { open: false, on: true };
        state.open = !state.open;
        this.states.set(behavior.khetId, state);
        this.applyVisual(behavior.khetId);
        this.broadcastState();
        if (state.open && behavior.autoCloseMs > 0) {
            clearTimeout(this.anims.get(`${behavior.khetId}-close`));
            const timer = setTimeout(() => {
                const current = this.states.get(behavior.khetId);
                if (current?.open) {
                    current.open = false;
                    this.applyVisual(behavior.khetId);
                    this.broadcastState();
                    import('../interactions/worldStateRuntime.js').then(({ worldStateRuntime }) => {
                        const persist = worldStateRuntime.snapshot().some((entry) => entry.khetId === behavior.khetId);
                        if (!persist) return;
                        return worldStateRuntime.notePersistentChange({
                            khetIds: [behavior.khetId],
                            persistState: true,
                        });
                    }).catch(() => {});
                }
            }, behavior.autoCloseMs);
            this.anims.set(`${behavior.khetId}-close`, timer);
        }
        return true;
    }

    toggleSwitch(behavior) {
        const state = this.states.get(behavior.khetId) || { open: false, on: true };
        state.on = !state.on;
        this.states.set(behavior.khetId, state);
        this.applyLights(behavior, state.on);
        this.broadcastState();
        return true;
    }

    applyLights(behavior, on) {
        worldLightRuntime.ensure();
        const lights = worldLightRuntime.definitions();
        for (const light of lights) {
            const matchId = behavior.lightIds.includes(light.lightId);
            const matchGroup = behavior.lightGroup && light.group === behavior.lightGroup;
            if (!matchId && !matchGroup) continue;
            worldLightRuntime.manager?.updateLight(light.lightId, { enabled: Boolean(on) });
        }
    }

    sit(behavior) {
        const mesh = findKhetMesh(behavior.khetId);
        if (!mesh) return false;
        const facing = (behavior.seatFacing || 0) * Math.PI / 180;
        const pos = mesh.position;
        this.placeAvatar(pos.x, pos.y + behavior.seatHeight, pos.z, facing + mesh.rotation.y);
        this.seatedKhetId = behavior.khetId;
        showToast('Seated. Move or jump to stand.');
        return true;
    }

    stand() {
        if (!this.seatedKhetId) return;
        this.seatedKhetId = null;
    }

    teleport(behavior) {
        const [x, y, z] = behavior.targetPosition;
        const yaw = behavior.targetRotation[1] || 0;
        this.placeAvatar(x, y, z, yaw);
        return true;
    }

    placeAvatar(x, y, z, yaw = 0) {
        const body = avatarState.avatarBody;
        if (body?.setTranslation) body.setTranslation({ x, y, z }, true);
        if (avatarState.avatarMesh) {
            avatarState.avatarMesh.position.set(x, y, z);
            avatarState.avatarMesh.rotation.y = yaw;
        }
        if (viewerState.playerRig) viewerState.playerRig.position.set(x, y, z);
    }

    async showSign(behavior) {
        const { showNoticeDialog } = await import('../ui/dialogs.js');
        await showNoticeDialog({
            title: behavior.title || 'Info',
            message: behavior.text || 'No details yet.',
        });
        return true;
    }

    applyVisual(khetId) {
        const behavior = this.behaviors.get(khetId);
        const mesh = findKhetMesh(khetId);
        if (!behavior || !mesh) return;
        if (!mesh.userData.behaviorClosed) {
            mesh.userData.behaviorClosed = {
                position: mesh.position.clone(),
                rotation: mesh.rotation.clone(),
            };
        }
        const closed = mesh.userData.behaviorClosed;
        const state = this.states.get(khetId) || { open: false, on: true };
        if (behavior.type === 'door') {
            const open = Boolean(state.open);
            if (behavior.doorMotion === 'slide') {
                mesh.position.copy(closed.position);
                if (open) mesh.position.x += 1.1;
            } else {
                mesh.rotation.copy(closed.rotation);
                if (open) mesh.rotation.y += Math.PI / 2;
            }
            setDoorColliderEnabled(mesh, !open);
            mesh.userData.behaviorAnimated = true;
            const body = mesh.userData.body;
            if (body?.setTranslation && body?.setRotation) {
                body.setTranslation({ x: mesh.position.x, y: mesh.position.y, z: mesh.position.z }, true);
                const q = mesh.quaternion;
                body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
            }
        }
        if (behavior.type === 'light_switch') {
            this.applyLights(behavior, state.on !== false);
        }
    }

    applyAllVisuals() {
        for (const khetId of this.behaviors.keys()) this.applyVisual(khetId);
    }

    aimedBehavior() {
        const camera = viewerState.camera;
        if (!camera) return null;
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
        const meshes = sceneObjects.filter((obj) => this.behaviors.has(obj?.userData?.khetId));
        const hits = raycaster.intersectObjects(meshes, true);
        if (!hits.length) return null;
        let current = hits[0].object;
        while (current) {
            if (current.userData?.khetId && this.behaviors.has(current.userData.khetId)) {
                const avatar = playerWorldPosition() || camera.position;
                if (avatar.distanceTo(current.position) <= INTERACT_DISTANCE + 2) {
                    return current.userData.khetId;
                }
            }
            current = current.parent;
        }
        return null;
    }

    nearbyBehavior() {
        const avatar = playerWorldPosition() || viewerState.camera?.position;
        if (!avatar) return null;
        let best = null;
        let bestDist = INTERACT_DISTANCE;
        for (const behavior of this.behaviors.values()) {
            if (!behavior || behavior.type === 'none') continue;
            const mesh = findKhetMesh(behavior.khetId);
            if (!mesh) continue;
            const dist = avatar.distanceTo(mesh.position);
            if (dist <= bestDist) {
                best = behavior.khetId;
                bestDist = dist;
            }
        }
        return best;
    }

    updateFromViewer() {
        if (viewerState.sceneEditorActive) return;
        const avatar = playerWorldPosition();
        if (!avatar) return;
        // Step teleports are represented as proximity_enter interaction points.
    }

    broadcastState() {
        import('../network/peermesh.js').then(({ online }) => {
            online?.send?.('behaviorstate', this.snapshotStates());
        }).catch(() => {});
    }

    bindInput() {
        if (this.bound || typeof window === 'undefined') return;
        this.bound = true;
        window.addEventListener('keydown', (event) => {
            if (viewerState.sceneEditorActive) return;
            if (typeof event.key !== 'string') return;
            const key = event.key.toLowerCase();
            if (this.seatedKhetId && ['w', 'a', 's', 'd', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
                this.stand();
            }
            if (key === 'e') {
                // Unified interaction points own the E trigger in live mode.
            }
        });
        viewerState.canvas?.addEventListener('click', (event) => {
            if (viewerState.sceneEditorActive || event.button !== 0) return;
            const camera = viewerState.camera;
            const canvas = viewerState.canvas;
            if (!camera || !canvas) return;
            const rect = canvas.getBoundingClientRect();
            const pointer = new THREE.Vector2(
                ((event.clientX - rect.left) / rect.width) * 2 - 1,
                -((event.clientY - rect.top) / rect.height) * 2 + 1,
            );
            // Click-to-use is routed through the unified interaction-point runtime.
        });
    }

    triggerFromRay(raycaster) {
        return import('./interactions.js').then(({ interactionRuntime }) => (
            interactionRuntime.triggerFromRay(raycaster)
        )).catch(() => false);
    }
}

export const behaviorRuntime = new BehaviorRuntime();

/**
 * Sync behaviors for world.
 * @returns {Promise<*>}
 * Side effect: Calls a canister actor.
 */
export async function syncBehaviorsForWorld() {
    const { loadBehaviorsForNode } = await import('../behaviors/persist.js');
    const { online } = await import('../network/peermesh.js');
    const list = await loadBehaviorsForNode({
        nodeType: nodeSettings.nodeType,
        peerBehaviors: online.behaviors || [],
        getActor: async () => {
            const { getUserNodeActor } = await import('../nodes/nodeManager.js');
            return getUserNodeActor();
        },
    });
    behaviorRuntime.replaceAll(list);
    behaviorRuntime.bindInput();
    return list;
}

/**
 * Persist behaviors.
 * @returns {Promise<*>}
 * Side effect: Calls a canister actor.
 */
export async function persistBehaviors() {
    const { persistBehaviorsForNode } = await import('../behaviors/persist.js');
    return persistBehaviorsForNode(behaviorRuntime.definitions(), {
        nodeType: nodeSettings.nodeType,
        canBuild: nodeSettings.canBuild,
        getActor: async () => {
            const { getUserNodeActor } = await import('../nodes/nodeManager.js');
            return getUserNodeActor();
        },
    });
}
