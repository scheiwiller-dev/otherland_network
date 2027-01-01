/** Pose helpers for khet position, Euler rotation, and scale. */
import { normalizeTexturesForCanister } from '../materials/materialConfig.js';
import { applyKhetLabelDefaults } from './label.js';

export const DEFAULT_POSITION = [0, 0, 0];
export const DEFAULT_ROTATION = [0, 0, 0];
export const DEFAULT_SCALE = [1, 1, 1];
export const TRANSLATE_SNAP = 0.25;
export const ROTATE_SNAP_DEG = 15;
export const SCALE_SNAP = 0.1;

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

function isNumericTuple(value) {
    return value != null
        && typeof value !== 'string'
        && typeof value.length === 'number'
        && value.length >= 3
        && typeof Number(value[0]) === 'number'
        && !Array.isArray(value[0]);
}

/** Unwrap a Candid opt, nested tuple, or plain [x, y, z] into three numbers. */
export function normalizeVec3(value, fallback = DEFAULT_POSITION) {
    if (value == null) return [...fallback];
    if (Array.isArray(value) && value.length === 0) return [...fallback];
    if (Array.isArray(value) && value.length === 1) {
        return normalizeVec3(value[0], fallback);
    }
    if (isNumericTuple(value)) {
        const x = Number(value[0]);
        const y = Number(value[1]);
        const z = Number(value[2]);
        return [
            Number.isFinite(x) ? x : fallback[0],
            Number.isFinite(y) ? y : fallback[1],
            Number.isFinite(z) ? z : fallback[2],
        ];
    }
    return [...fallback];
}

/**
 * Normalize position.
 * @param {*} value
 * @returns {*}
 */
export function normalizePosition(value) {
    return normalizeVec3(value, DEFAULT_POSITION);
}

/**
 * Normalize rotation.
 * @param {*} value
 * @returns {*}
 */
export function normalizeRotation(value) {
    return normalizeVec3(value, DEFAULT_ROTATION);
}

/**
 * Normalize scale.
 * @param {*} value
 * @returns {*}
 */
export function normalizeScale(value) {
    return normalizeVec3(value, DEFAULT_SCALE);
}

/**
 * Degrees to radians.
 * @param {Array} degrees
 * @returns {*}
 */
export function degreesToRadians(degrees) {
    return normalizeVec3(degrees, DEFAULT_ROTATION).map((deg) => deg * DEG);
}

/**
 * Radians to degrees.
 * @param {Array} radians
 * @returns {*}
 */
export function radiansToDegrees(radians) {
    return normalizeRotation(radians).map((rad) => rad * RAD);
}

/**
 * Snap value.
 * @param {*} value
 * @param {*} step
 * @returns {number}
 */
export function snapValue(value, step) {
    const n = Number(value);
    const s = Number(step);
    if (!Number.isFinite(n)) return 0;
    if (!Number.isFinite(s) || s === 0) return n;
    return Math.round(n / s) * s;
}

/**
 * Snap vec3.
 * @param {Array} values
 * @param {*} step
 * @returns {*}
 */
export function snapVec3(values, step) {
    return normalizeVec3(values).map((value) => snapValue(value, step));
}

/** TreeHouse / in-memory pose: plain arrays, rotation defaulting to zeros. */
export function applyKhetPoseDefaults(khet) {
    if (!khet || typeof khet !== 'object') return khet;
    khet.position = normalizePosition(khet.position);
    khet.rotation = normalizeRotation(khet.rotation);
    khet.scale = normalizeScale(khet.scale);
    khet.colliderMode = normalizeColliderMode(khet.colliderMode);
    applyKhetLabelDefaults(khet);
    return khet;
}

export const COLLIDER_MODES = ['auto', 'trimesh', 'box', 'sphere', 'none'];

/**
 * Normalize collider mode.
 * @param {*} value
 * @returns {*}
 */
export function normalizeColliderMode(value) {
    return COLLIDER_MODES.includes(value) ? value : 'auto';
}

function isTexturePair(entry) {
    return Array.isArray(entry) && entry.length >= 2 && (typeof entry[0] === 'string' || typeof entry[0] === 'number');
}

function unwrapCandidVec(value, isItem) {
    if (value == null) return [];
    if (!Array.isArray(value) || value.length === 0) return [];
    if (value.length === 1 && Array.isArray(value[0]) && (value[0].length === 0 || isItem(value[0][0]) || value[0].every(isItem))) {
        if (isItem(value[0])) return value;
        return value[0];
    }
    return value;
}

/** Candid `opt T`: `[]` for none, `[inner]` for some. Leaves already-wrapped values intact. */
export function candidOpt(value) {
    if (value == null) return [];
    if (Array.isArray(value) && value.length === 0) return [];
    if (Array.isArray(value) && value.length === 1) return value;
    return [value];
}

/** Candid `opt vec T` from a raw array or an already-wrapped `[vec]`. */
export function candidOptVec(value, isItem = (item) => item != null) {
    const inner = unwrapCandidVec(value, isItem).filter((item) => isItem(item));
    if (!inner.length) return [];
    return [inner];
}

/**
 * Candid opt textures.
 * @param {*} value
 * @returns {*}
 */
export function candidOptTextures(value) {
    return candidOptVec(normalizeTexturesForCanister(value), isTexturePair);
}

/** Candid `opt text` from a raw string or already-wrapped `[text]`. */
export function candidOptText(value) {
    if (value == null) return [];
    if (Array.isArray(value) && value.length === 0) return [];
    if (Array.isArray(value) && value.length === 1 && typeof value[0] === 'string') {
        return value[0] ? value : [];
    }
    if (typeof value === 'string') return value ? [value] : [];
    return [];
}

/** Candid `opt record { principal; text; nat }` from a raw tuple or `[[...]]`. */
export function candidOptGltfDataRef(value) {
    if (value == null) return [];
    if (!Array.isArray(value) || value.length === 0) return [];
    if (value.length === 1 && Array.isArray(value[0]) && value[0].length >= 3) return value;
    if (value.length >= 3 && !Array.isArray(value[0])) return [value];
    return [];
}

/** Candid KhetMetadata for initKhetUpload / updateKhetMetadata. */
export function khetMetadataForCanister(khet, pose = {}) {
    const position = pose.position ? normalizePosition(pose.position) : normalizePosition(khet.position);
    const rotation = pose.rotation ? normalizeRotation(pose.rotation) : normalizeRotation(khet.rotation);
    const scale = pose.scale ? normalizeScale(pose.scale) : normalizeScale(khet.scale);
    const textures = normalizeTexturesForCanister(khet.textures);
    const animations = unwrapCandidVec(khet.animations, (item) => typeof item === 'string')
        .filter((item) => typeof item === 'string');
    return {
        khetId: khet.khetId,
        khetType: khet.khetType,
        gltfDataSize: khet.gltfDataSize ?? 0,
        gltfDataRef: candidOptGltfDataRef(khet.gltfDataRef),
        position,
        originalSize: khet.originalSize ?? [0, 0, 0],
        scale,
        rotation: [rotation],
        textures: textures.length ? [textures] : [],
        animations: animations.length ? [animations] : [],
        code: candidOptText(khet.code),
        hash: khet.hash ?? '',
    };
}

/** Persistable transform payload used by the 3D editor and tests. */
export function serializeKhetTransform(khet, pose = {}) {
    return {
        khetId: khet?.khetId ?? '',
        position: pose.position ? normalizePosition(pose.position) : normalizePosition(khet?.position),
        rotation: pose.rotation ? normalizeRotation(pose.rotation) : normalizeRotation(khet?.rotation),
        scale: pose.scale ? normalizeScale(pose.scale) : normalizeScale(khet?.scale),
    };
}
