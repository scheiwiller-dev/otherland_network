/**
 * Portal crossing: player pose read/write, same-node teleport, and cross-node arrival spawn.
 * Arrival uses the destination exit portal when `targetPortalId` is set; otherwise default spawn.
 */
import * as THREE from 'three';
import { keys } from '../input/keys.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('portals/crossing');

/**
 * Read player pose sync.
 * @param {*} viewerState
 * @param {*} avatarState
 * @returns {object}
 */
export function readPlayerPoseSync(viewerState, avatarState) {
    const isVR = Boolean(viewerState.renderer?.xr?.isPresenting);
    const body = avatarState.avatarBody;
    let position;
    if (isVR && body) {
        const t = body.translation();
        position = new THREE.Vector3(t.x, t.y, t.z);
    } else if (viewerState.playerRig) {
        position = viewerState.playerRig.position.clone();
    } else if (avatarState.avatarMesh) {
        position = avatarState.avatarMesh.position.clone();
    } else if (viewerState.camera) {
        position = viewerState.camera.position.clone();
    } else {
        position = new THREE.Vector3();
    }
    const quaternion = viewerState.camera
        ? viewerState.camera.quaternion.clone()
        : new THREE.Quaternion();
    let velocity = null;
    if (body?.linvel) {
        const v = body.linvel();
        velocity = new THREE.Vector3(v.x, v.y, v.z);
    }
    return { position, quaternion, velocity };
}

/**
 * Apply player teleport sync.
 * @param {*} transformed
 * @param {object} options Fields: viewerState, avatarState, lookState.
 * @returns {void}
 */
export function applyPlayerTeleportSync(transformed, { viewerState, avatarState, lookState }) {
    if (!transformed) return;
    const { position, quaternion, velocity } = transformed;
    const previous = viewerState.playerRig
        ? viewerState.playerRig.position.clone()
        : (viewerState.camera ? viewerState.camera.position.clone() : position.clone());
    const delta = position.clone().sub(previous);

    if (viewerState.camera) {
        viewerState.camera.position.add(delta);
        viewerState.camera.quaternion.copy(quaternion);
        const euler = new THREE.Euler().setFromQuaternion(quaternion, 'YXZ');
        lookState.yaw = euler.y;
        lookState.pitch = euler.x;
    }
    if (viewerState.playerRig) {
        viewerState.playerRig.position.copy(position);
    }
    if (avatarState.avatarMesh && avatarState.avatarMesh.parent !== viewerState.playerRig) {
        avatarState.avatarMesh.position.copy(position);
    }
    if (avatarState.avatarBody) {
        avatarState.avatarBody.setTranslation({ x: position.x, y: position.y, z: position.z }, true);
        if (velocity) {
            avatarState.avatarBody.setLinvel({ x: velocity.x, y: velocity.y, z: velocity.z }, true);
        }
        avatarState.avatarBody.wakeUp?.();
    }
}

/**
 * Handle portal door event.
 * @param {*} manager
 * @param {*} portal
 * @param {*} runtime
 * @param {object} options Fields: confirm.
 * @returns {Promise<void>}
 */
export async function handlePortalDoorEvent(manager, portal, runtime, { confirm = true } = {}) {
    if (!portal || portal.definition.mode !== 'door') return false;
    if (confirm && portal.definition.confirmEntry) {
        const { showConfirmDialog } = await import('../ui/dialogs.js');
        const ok = await showConfirmDialog({
            title: 'Enter portal',
            message: `Travel through the portal to ${portal.definition.destinationLabel}?`,
            confirmLabel: 'Enter',
        });
        if (!ok) return false;
    }
    if (portal.definition.targetNodeId && !portal.definition.linkedPortalId) {
        try {
            const { nodeSettings } = await import('../runtime/nodeState.js');
            const { enterWorld } = await import('../ui/treehouseControls.js');
            const targetId = portal.definition.targetNodeId;
            runtime.pendingArrival = {
                targetNodeId: targetId,
                targetPortalId: portal.definition.targetPortalId || null,
            };
            if (targetId === 'TreeHouse') {
                await nodeSettings.changeNode({ type: 0, id: 'TreeHouse' });
            } else {
                await nodeSettings.changeNode({ type: 3, id: targetId });
            }
            const entered = await enterWorld({ lockPointer: false });
            if (!entered) {
                runtime.pendingArrival = null;
                return false;
            }
            await runtime.applyPendingArrival();
            return true;
        } catch (error) {
            runtime.pendingArrival = null;
            log.error('Portal node entry failed:', error);
            const { showNoticeDialog } = await import('../ui/dialogs.js');
            await showNoticeDialog({
                title: 'Portal unavailable',
                message: 'The destination node could not be entered from this portal.',
            });
            return false;
        }
    }
    return true;
}

/**
 * Apply pending arrival.
 * @param {*} runtime
 * @returns {Promise<boolean>}
 */
export async function applyPendingArrival(runtime) {
    const pending = runtime.pendingArrival;
    if (!pending?.targetPortalId) {
        runtime.pendingArrival = null;
        return false;
    }
    const modules = await runtime.ensureModules();
    const manager = runtime.ensure();
    const { resolveExitPortal, exitPortalSpawnPose } = await import('./linking.js');
    const exit = resolveExitPortal(manager.definitions(), pending.targetPortalId);
    runtime.pendingArrival = null;
    if (!exit) return false;
    const pose = readPlayerPoseSync(modules.viewerState, modules.avatarState);
    const spawn = exitPortalSpawnPose(exit, { playerY: pose.position?.y });
    applyPlayerTeleportSync({
        position: spawn.position,
        quaternion: spawn.quaternion,
        velocity: null,
    }, modules);
    manager.crossingTracker.noteArrival(exit.id, 1, manager.now());
    manager.prevPlayerPos = spawn.position.clone();
    return true;
}

/**
 * Handle portal cross.
 * @param {*} runtime
 * @param {*} portal
 * @param {*} pose
 * @returns {Promise<*>}
 */
export async function handlePortalCross(runtime, portal, pose) {
    if (!portal) return;
    const manager = runtime.ensure();
    runtime.crossingBusy = true;
    try {
        if (portal.definition.mode === 'barrier' || portal.definition.linkedPortalId) {
            if (portal.definition.mode === 'door') {
                const entered = await manager.handleDoorEvent(portal);
                if (!entered) return;
            }
            manager.applyCrossing(portal, pose);
            return;
        }
        await manager.handleDoorEvent(portal);
    } finally {
        runtime.crossingBusy = false;
    }
}

/**
 * Maybe interact portal.
 * @param {*} runtime
 * @param {*} pose
 * @returns {*}
 */
export function maybeInteractPortal(runtime, pose) {
    if (!keys.has('f') || runtime.crossingBusy) return;
    const manager = runtime.ensure();
    let nearest = null;
    let nearestDist = 2.4;
    for (const portal of manager.portals.values()) {
        if (portal.definition.mode !== 'door' || !portal.open) continue;
        const dist = manager.playerDistance(portal, pose.position);
        if (dist < nearestDist) {
            nearest = portal;
            nearestDist = dist;
        }
    }
    if (!nearest) return;
    keys.delete('f');
    if (nearest.definition.destinationMode === 'dialable' && !nearest.definition.linkedPortalId) {
        runtime.openDialer(nearest.id);
        return;
    }
    runtime.handleCross(nearest, pose);
}
