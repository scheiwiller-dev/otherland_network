/**
 * Native VR grab / transform for 3D Edit Mode.
 * Pure pose math stays exported so unit tests can cover offset, distance,
 * yaw, two-hand scale, and the release commit callback without WebXR hardware.
 */
import * as THREE from 'three';

export const MIN_GRAB_DISTANCE = 0.15;
export const DISTANCE_SPEED = 1.4;
export const YAW_SPEED = 1.8;

const _controllerPos = new THREE.Vector3();
const _controllerQuat = new THREE.Quaternion();
const _objectPos = new THREE.Vector3();
const _objectQuat = new THREE.Quaternion();
const _yaw = new THREE.Quaternion();

export function captureGrabOffset({
    controllerPosition,
    controllerQuaternion,
    objectPosition,
    objectQuaternion,
} = {}) {
    const controllerPos = new THREE.Vector3().copy(controllerPosition || { x: 0, y: 0, z: 0 });
    const controllerQuat = new THREE.Quaternion().copy(controllerQuaternion || { x: 0, y: 0, z: 0, w: 1 });
    const objectPos = new THREE.Vector3().copy(objectPosition || { x: 0, y: 0, z: 0 });
    const objectQuat = new THREE.Quaternion().copy(objectQuaternion || { x: 0, y: 0, z: 0, w: 1 });
    const inverse = controllerQuat.clone().invert();
    const offset = objectPos.clone().sub(controllerPos).applyQuaternion(inverse);
    const distance = Math.max(MIN_GRAB_DISTANCE, offset.length() || MIN_GRAB_DISTANCE);
    const direction = offset.lengthSq() > 1e-8 ? offset.clone().normalize() : new THREE.Vector3(0, 0, -1);
    return {
        offset: { x: offset.x, y: offset.y, z: offset.z },
        direction: { x: direction.x, y: direction.y, z: direction.z },
        distance,
        rotationOffset: inverse.multiply(objectQuat),
        startScale: { x: 1, y: 1, z: 1 },
    };
}

export function applyGrabPose({
    controllerPosition,
    controllerQuaternion,
    grab,
    distance = grab?.distance,
    yaw = 0,
} = {}) {
    const controllerPos = new THREE.Vector3().copy(controllerPosition || { x: 0, y: 0, z: 0 });
    const controllerQuat = new THREE.Quaternion().copy(controllerQuaternion || { x: 0, y: 0, z: 0, w: 1 });
    const direction = new THREE.Vector3().copy(grab?.direction || { x: 0, y: 0, z: -1 }).normalize();
    const local = direction.multiplyScalar(Math.max(MIN_GRAB_DISTANCE, distance || MIN_GRAB_DISTANCE));
    const world = local.applyQuaternion(controllerQuat);
    const position = controllerPos.add(world);
    const rotationOffset = grab?.rotationOffset
        ? new THREE.Quaternion().copy(grab.rotationOffset)
        : new THREE.Quaternion();
    _yaw.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw || 0);
    const quaternion = controllerQuat.clone().multiply(rotationOffset).multiply(_yaw);
    return {
        position: { x: position.x, y: position.y, z: position.z },
        quaternion: { x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w },
    };
}

export function adjustGrabDistance(distance, stickY, dt = 1 / 60) {
    // WebXR stick Y is -1 when pushed forward: push away, pull closer.
    const next = (distance || MIN_GRAB_DISTANCE) + (-(stickY || 0) * DISTANCE_SPEED * dt);
    return Math.max(MIN_GRAB_DISTANCE, next);
}

export function adjustGrabYaw(yaw, stickX, dt = 1 / 60) {
    return (yaw || 0) + (stickX || 0) * YAW_SPEED * dt;
}

export function twoHandScaleFactor(startDistance, currentDistance) {
    const start = Number(startDistance);
    const current = Number(currentDistance);
    if (!Number.isFinite(start) || start < 1e-4) return 1;
    if (!Number.isFinite(current) || current < 0) return 1;
    return current / start;
}

export function scaleFromFactor(startScale, factor) {
    const scale = startScale || { x: 1, y: 1, z: 1 };
    const next = Number.isFinite(factor) ? factor : 1;
    return {
        x: (scale.x ?? scale[0] ?? 1) * next,
        y: (scale.y ?? scale[1] ?? 1) * next,
        z: (scale.z ?? scale[2] ?? 1) * next,
    };
}

function readControllerPose(controller) {
    controller.updateMatrixWorld?.(true);
    controller.getWorldPosition(_controllerPos);
    controller.getWorldQuaternion(_controllerQuat);
    return {
        position: { x: _controllerPos.x, y: _controllerPos.y, z: _controllerPos.z },
        quaternion: { x: _controllerQuat.x, y: _controllerQuat.y, z: _controllerQuat.z, w: _controllerQuat.w },
    };
}

function handActions(actions, handedness) {
    if (handedness === 'left') {
        return {
            grab: actions?.grab?.left,
            stick: actions?.move,
        };
    }
    return {
        grab: actions?.grab?.right,
        stick: { x: actions?.turn?.x || 0, y: actions?.turn?.y || 0 },
    };
}

export function createVrGrab({
    onCommit,
    getMeshes,
    isEditActive,
    isMenuBlocking,
    readPose,
} = {}) {
    const state = {
        active: false,
        khetId: null,
        primaryHand: null,
        grab: null,
        distance: MIN_GRAB_DISTANCE,
        yaw: 0,
        beforePose: null,
        startScale: { x: 1, y: 1, z: 1 },
        twoHand: false,
        startHandDistance: 1,
        consumeMove: false,
        consumeTurn: false,
    };

    function reset() {
        state.active = false;
        state.khetId = null;
        state.primaryHand = null;
        state.grab = null;
        state.distance = MIN_GRAB_DISTANCE;
        state.yaw = 0;
        state.beforePose = null;
        state.twoHand = false;
        state.consumeMove = false;
        state.consumeTurn = false;
    }

    function begin({
        khetId,
        handedness,
        controllerPosition,
        controllerQuaternion,
        objectPosition,
        objectQuaternion,
        objectScale,
        beforePose,
    }) {
        state.active = true;
        state.khetId = khetId;
        state.primaryHand = handedness;
        state.grab = captureGrabOffset({
            controllerPosition,
            controllerQuaternion,
            objectPosition,
            objectQuaternion,
        });
        state.distance = state.grab.distance;
        state.yaw = 0;
        state.beforePose = beforePose || null;
        state.startScale = {
            x: objectScale?.x ?? objectScale?.[0] ?? 1,
            y: objectScale?.y ?? objectScale?.[1] ?? 1,
            z: objectScale?.z ?? objectScale?.[2] ?? 1,
        };
        state.twoHand = false;
        return state;
    }

    function release() {
        if (!state.active) return null;
        const payload = {
            khetId: state.khetId,
            beforePose: state.beforePose,
        };
        reset();
        if (typeof onCommit === 'function') {
            Promise.resolve(onCommit(payload)).catch(() => {});
        }
        return payload;
    }

    function raycastMesh(controller, meshes) {
        if (!controller || !meshes?.length) return null;
        const raycaster = new THREE.Raycaster();
        if (typeof raycaster.setFromXRController === 'function') {
            raycaster.setFromXRController(controller);
        } else {
            return null;
        }
        const hits = raycaster.intersectObjects(meshes, true);
        for (const hit of hits) {
            let current = hit.object;
            while (current) {
                if (current.userData?.khetId && !current.userData?.isAvatar) {
                    return current.userData.khetId ? current : hit.object;
                }
                current = current.parent;
            }
        }
        return null;
    }

    function findMesh(khetId, meshes) {
        return (meshes || []).find((mesh) => mesh.userData?.khetId === khetId) || null;
    }

    function update({
        dt = 1 / 60,
        controllers = [],
        actions = {},
        applyPose,
    } = {}) {
        state.consumeMove = false;
        state.consumeTurn = false;
        const editActive = typeof isEditActive === 'function' ? isEditActive() : true;
        if (!editActive) {
            if (state.active) release();
            return { grabbing: false, consumeMove: false, consumeTurn: false };
        }

        const meshes = typeof getMeshes === 'function' ? getMeshes() : [];
        const byHand = {};
        for (const controller of controllers) {
            const handedness = controller.inputSource?.handedness;
            if (handedness !== 'left' && handedness !== 'right') continue;
            byHand[handedness] = controller;
        }

        if (!state.active) {
            for (const handedness of ['right', 'left']) {
                const controller = byHand[handedness];
                const hand = handActions(actions, handedness);
                if (!controller || !hand.grab?.justPressed) continue;
                if (typeof isMenuBlocking === 'function' && isMenuBlocking(controller)) continue;
                const hit = raycastMesh(controller, meshes);
                const khetId = hit?.userData?.khetId;
                const mesh = khetId ? findMesh(khetId, meshes) || hit : null;
                if (!mesh?.userData?.khetId) continue;
                mesh.getWorldPosition(_objectPos);
                mesh.getWorldQuaternion(_objectQuat);
                const pose = readControllerPose(controller);
                begin({
                    khetId: mesh.userData.khetId,
                    handedness,
                    controllerPosition: pose.position,
                    controllerQuaternion: pose.quaternion,
                    objectPosition: { x: _objectPos.x, y: _objectPos.y, z: _objectPos.z },
                    objectQuaternion: { x: _objectQuat.x, y: _objectQuat.y, z: _objectQuat.z, w: _objectQuat.w },
                    objectScale: { x: mesh.scale.x, y: mesh.scale.y, z: mesh.scale.z },
                    beforePose: typeof readPose === 'function' ? readPose(mesh.userData.khetId) : null,
                });
                break;
            }
        }

        if (!state.active) {
            return { grabbing: false, consumeMove: false, consumeTurn: false };
        }

        const primary = byHand[state.primaryHand];
        const otherHand = state.primaryHand === 'left' ? 'right' : 'left';
        const secondary = byHand[otherHand];
        const primaryHand = handActions(actions, state.primaryHand);
        const secondaryHand = handActions(actions, otherHand);

        if (primaryHand.grab?.justReleased && !secondaryHand.grab?.pressed) {
            release();
            return { grabbing: false, consumeMove: false, consumeTurn: false };
        }
        if (!primaryHand.grab?.pressed && secondaryHand.grab?.pressed && secondary) {
            state.primaryHand = otherHand;
        }
        if (!handActions(actions, state.primaryHand).grab?.pressed && !secondaryHand.grab?.pressed) {
            release();
            return { grabbing: false, consumeMove: false, consumeTurn: false };
        }

        const activeController = byHand[state.primaryHand] || primary;
        if (!activeController) {
            return { grabbing: true, consumeMove: true, consumeTurn: true };
        }

        const stick = handActions(actions, state.primaryHand).stick || { x: 0, y: 0 };
        if (Math.abs(stick.y || 0) > 0.12 || Math.abs(stick.x || 0) > 0.12) {
            state.distance = adjustGrabDistance(state.distance, stick.y || 0, dt);
            state.yaw = adjustGrabYaw(state.yaw, stick.x || 0, dt);
            state.consumeMove = state.primaryHand === 'left';
            state.consumeTurn = state.primaryHand === 'right';
        } else {
            state.consumeMove = state.primaryHand === 'left' && (Math.abs(stick.x) > 0.12 || Math.abs(stick.y) > 0.12);
            state.consumeTurn = state.primaryHand === 'right';
        }

        let scale = { ...state.startScale };
        if (secondary && secondaryHand.grab?.pressed) {
            const a = readControllerPose(activeController);
            const b = readControllerPose(secondary);
            const current = Math.hypot(
                a.position.x - b.position.x,
                a.position.y - b.position.y,
                a.position.z - b.position.z,
            );
            if (!state.twoHand) {
                state.twoHand = true;
                state.startHandDistance = Math.max(current, 1e-4);
            }
            scale = scaleFromFactor(state.startScale, twoHandScaleFactor(state.startHandDistance, current));
        } else {
            state.twoHand = false;
        }

        const pose = readControllerPose(activeController);
        const next = applyGrabPose({
            controllerPosition: pose.position,
            controllerQuaternion: pose.quaternion,
            grab: state.grab,
            distance: state.distance,
            yaw: state.yaw,
        });
        if (typeof applyPose === 'function') {
            applyPose(state.khetId, { ...next, scale });
        }

        return {
            grabbing: true,
            khetId: state.khetId,
            consumeMove: true,
            consumeTurn: state.consumeTurn || state.primaryHand === 'right',
        };
    }

    return {
        begin,
        release,
        reset,
        update,
        getState() {
            return { ...state, grab: state.grab };
        },
    };
}
