/**
 * Shared portal-plane math for Node Portal Doors and Non-Euclidean Reality-Level Barriers.
 * Virtual camera: dst * rotY(PI) * inv(src) * playerCamera.
 */
import * as THREE from 'three';

const ROT_Y_PI = new THREE.Matrix4().makeRotationY(Math.PI);

const _srcInv = new THREE.Matrix4();
const _link = new THREE.Matrix4();
const _localPrev = new THREE.Vector3();
const _localCurr = new THREE.Vector3();
const _hit = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _linkQuat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _plane = new THREE.Plane();
const _normal = new THREE.Vector3();
const _point = new THREE.Vector3();
const _q = new THREE.Vector4();
const _clip = new THREE.Vector4();

export const DEFAULT_CROSSING_COOLDOWN_MS = 350;

function asMatrix4(value, target = new THREE.Matrix4()) {
    if (!value) return target.identity();
    if (value.isMatrix4) return target.copy(value);
    if (Array.isArray(value) && value.length === 16) return target.fromArray(value);
    if (value.elements) return target.fromArray(value.elements);
    return target.identity();
}

function asVector3(value, target = new THREE.Vector3()) {
    if (!value) return target.set(0, 0, 0);
    if (value.isVector3) return target.copy(value);
    if (Array.isArray(value)) return target.set(value[0] || 0, value[1] || 0, value[2] || 0);
    return target.set(value.x || 0, value.y || 0, value.z || 0);
}

function asQuaternion(value, target = new THREE.Quaternion()) {
    if (!value) return target.identity();
    if (value.isQuaternion) return target.copy(value);
    if (Array.isArray(value)) return target.set(value[0] || 0, value[1] || 0, value[2] || 0, value[3] ?? 1);
    return target.set(value.x || 0, value.y || 0, value.z || 0, value.w ?? 1);
}

/** Linked-portal transform: dst * rotY(PI) * inv(src). */
export function portalLinkMatrix(srcPortalMatrix, dstPortalMatrix, target = new THREE.Matrix4()) {
    asMatrix4(srcPortalMatrix, _srcInv).invert();
    asMatrix4(dstPortalMatrix, target);
    return target.multiply(ROT_Y_PI).multiply(_srcInv);
}

/**
 * Reflect/transform the main camera across srcPortal → dstPortal so looking
 * through srcPortal renders the exact perspective from dstPortal.
 */
export function computeVirtualCameraTransform(playerCameraMatrix, srcPortalMatrix, dstPortalMatrix) {
    const result = portalLinkMatrix(srcPortalMatrix, dstPortalMatrix, new THREE.Matrix4());
    result.multiply(asMatrix4(playerCameraMatrix, _link));
    return result;
}

/**
 * Lengyel oblique frustum near-plane clipping.
 * `clipPlaneCameraSpace` is a Vector4 (nx, ny, nz, w) in camera space; w should be negative
 * so the camera sits on the negative side of the plane.
 */
export function applyObliqueNearPlane(projectionMatrix, clipPlaneCameraSpace, { clipBias = 0 } = {}) {
    if (!projectionMatrix?.elements || !clipPlaneCameraSpace) return projectionMatrix;

    _clip.set(
        clipPlaneCameraSpace.x ?? clipPlaneCameraSpace[0] ?? 0,
        clipPlaneCameraSpace.y ?? clipPlaneCameraSpace[1] ?? 0,
        clipPlaneCameraSpace.z ?? clipPlaneCameraSpace[2] ?? 0,
        clipPlaneCameraSpace.w ?? clipPlaneCameraSpace[3] ?? 0,
    );

    const e = projectionMatrix.elements;
    _q.x = (Math.sign(_clip.x) + e[8]) / e[0];
    _q.y = (Math.sign(_clip.y) + e[9]) / e[5];
    _q.z = -1.0;
    _q.w = (1.0 + e[10]) / e[14];

    const denom = _clip.dot(_q);
    if (!Number.isFinite(denom) || Math.abs(denom) < 1e-8) return projectionMatrix;
    _clip.multiplyScalar(2.0 / denom);

    e[2] = _clip.x;
    e[6] = _clip.y;
    e[10] = _clip.z + 1.0 - clipBias;
    e[14] = _clip.w;
    return projectionMatrix;
}

/** Destination portal clip plane in the virtual camera's view space. */
export function destinationClipPlaneCameraSpace(dstPortalMatrix, virtualCameraMatrix, target = new THREE.Vector4()) {
    asMatrix4(dstPortalMatrix, _link);
    _point.setFromMatrixPosition(_link);
    _normal.set(0, 0, 1).transformDirection(_link).normalize();
    _plane.setFromNormalAndCoplanarPoint(_normal, _point);

    asMatrix4(virtualCameraMatrix, _srcInv);
    const camPos = _pos.setFromMatrixPosition(_srcInv);
    if (_plane.distanceToPoint(camPos) > 0) {
        _plane.negate();
    }
    _plane.applyMatrix4(_srcInv.invert());
    return target.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
}

function sideSign(z, epsilon = 1e-5) {
    if (z > epsilon) return 1;
    if (z < -epsilon) return -1;
    return 0;
}

/**
 * Signed-distance plane crossing within the portal rectangle.
 * Works from either side; callers should combine with a cooldown/side-sign tracker.
 */
export function detectPortalCrossing(prevPos, currPos, portalMatrix, portalWidth, portalHeight) {
    asMatrix4(portalMatrix, _srcInv).invert();
    asVector3(prevPos, _localPrev).applyMatrix4(_srcInv);
    asVector3(currPos, _localCurr).applyMatrix4(_srcInv);

    const prevSide = sideSign(_localPrev.z);
    const currSide = sideSign(_localCurr.z);
    const halfW = Math.abs(portalWidth) * 0.5;
    const halfH = Math.abs(portalHeight) * 0.5;

    const result = {
        crossed: false,
        prevSide,
        currSide,
        prevDistance: _localPrev.z,
        currDistance: _localCurr.z,
        hitLocal: null,
        hitWorld: null,
    };

    if (prevSide === 0 || currSide === 0 || prevSide === currSide) {
        return result;
    }

    const denom = _localPrev.z - _localCurr.z;
    if (Math.abs(denom) < 1e-8) return result;
    const t = _localPrev.z / denom;
    if (t < 0 || t > 1) return result;

    _hit.set(
        _localPrev.x + (_localCurr.x - _localPrev.x) * t,
        _localPrev.y + (_localCurr.y - _localPrev.y) * t,
        0,
    );
    result.hitLocal = [_hit.x, _hit.y, 0];

    if (Math.abs(_hit.x) > halfW || Math.abs(_hit.y) > halfH) {
        return result;
    }

    asMatrix4(portalMatrix, _link);
    _pos.copy(_hit).applyMatrix4(_link);
    result.crossed = true;
    result.hitWorld = [_pos.x, _pos.y, _pos.z];
    return result;
}

/**
 * Teleport position + orientation across a linked portal pair.
 * Optional velocity is rotated by the same link transform.
 */
export function transformPoseThroughPortal(pos, quat, srcPortalMatrix, dstPortalMatrix, velocity = null) {
    portalLinkMatrix(srcPortalMatrix, dstPortalMatrix, _link);
    asVector3(pos, _pos).applyMatrix4(_link);
    _link.decompose(new THREE.Vector3(), _linkQuat, _scale);
    asQuaternion(quat, _quat).premultiply(_linkQuat);

    const transformed = {
        position: _pos.clone(),
        quaternion: _quat.clone(),
        velocity: null,
    };

    if (velocity) {
        const vel = asVector3(velocity, new THREE.Vector3());
        vel.applyQuaternion(_linkQuat);
        transformed.velocity = vel;
    }
    return transformed;
}

/** Prevent double-triggers after a crossing via cooldown and destination-side sign. */
export function createCrossingTracker({ cooldownMs = DEFAULT_CROSSING_COOLDOWN_MS } = {}) {
    let lastCrossAt = -Infinity;
    let lastPortalId = null;
    let lastExitSide = 0;

    return {
        reset() {
            lastCrossAt = -Infinity;
            lastPortalId = null;
            lastExitSide = 0;
        },
        consider(portalId, crossing, now = 0) {
            if (!crossing?.crossed) return false;
            if (now - lastCrossAt < cooldownMs) return false;
            if (lastPortalId === portalId && lastExitSide === crossing.currSide) return false;
            lastCrossAt = now;
            lastPortalId = portalId;
            lastExitSide = crossing.currSide;
            return true;
        },
        noteArrival(portalId, side, now = 0) {
            lastCrossAt = now;
            lastPortalId = portalId;
            lastExitSide = side;
        },
    };
}

/**
 * Next portal open state.
 * @param {object} options Fields: currentlyOpen, distance, openRange, closeRange.
 * @returns {void}
 */
export function nextPortalOpenState({
    currentlyOpen = false,
    distance = Infinity,
    openRange = 8,
    closeRange = 10,
} = {}) {
    const dist = Number(distance);
    const openAt = Number(openRange);
    const closeAt = Math.max(Number(closeRange), openAt);
    if (!Number.isFinite(dist)) return Boolean(currentlyOpen);
    if (currentlyOpen) return dist <= closeAt;
    return dist <= openAt;
}

/**
 * Portal matrix from pose.
 * @param {object} options Fields: position, rotation.
 * @param {*} target
 * @returns {void}
 */
export function portalMatrixFromPose({ position = [0, 0, 0], rotation = [0, 0, 0] } = {}, target = new THREE.Matrix4()) {
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(
        rotation[0] || 0,
        rotation[1] || 0,
        rotation[2] || 0,
        'XYZ',
    ));
    return target.compose(asVector3(position, new THREE.Vector3()), quat, new THREE.Vector3(1, 1, 1));
}
