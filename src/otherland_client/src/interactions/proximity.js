/**
 * Pure proximity helpers for live-mode glow, HUD targeting, and threshold triggers.
 */
import { clampInteractionRange, DEFAULT_INTERACTION_RANGE } from './definition.js';

export const GLOW_FAR_MULTIPLIER = 1.5;

/**
 * Glow far distance.
 * @param {*} range
 * @returns {*}
 */
export function glowFarDistance(range = DEFAULT_INTERACTION_RANGE) {
    return clampInteractionRange(range) * GLOW_FAR_MULTIPLIER;
}

/**
 * Glow band.
 * @param {number} distance
 * @param {*} range
 * @returns {string}
 */
export function glowBand(distance, range = DEFAULT_INTERACTION_RANGE) {
    const dist = Number(distance);
    const radius = clampInteractionRange(range);
    if (!Number.isFinite(dist) || dist > glowFarDistance(radius)) return 'hidden';
    if (dist > radius) return 'approach';
    return 'in_range';
}

/**
 * Glow opacity.
 * @param {number} distance
 * @param {*} range
 * @param {object} options Fields: active.
 * @returns {void}
 */
export function glowOpacity(distance, range = DEFAULT_INTERACTION_RANGE, { active = false } = {}) {
    const dist = Number(distance);
    const radius = clampInteractionRange(range);
    const far = glowFarDistance(radius);
    if (!Number.isFinite(dist) || dist > far) return 0;
    if (dist > radius) {
        const t = (far - dist) / (far - radius);
        return 0.12 + Math.max(0, Math.min(1, t)) * 0.38;
    }
    return active ? 0.82 : 0.55;
}

/**
 * Next proximity crossing.
 * @param {*} wasInside
 * @param {number} distance
 * @param {*} range
 * @returns {object}
 */
export function nextProximityCrossing(wasInside, distance, range = DEFAULT_INTERACTION_RANGE) {
    const inside = Number(distance) <= clampInteractionRange(range);
    let event = null;
    if (!wasInside && inside) event = 'proximity_enter';
    if (wasInside && !inside) event = 'proximity_exit';
    return { inside, event };
}

/**
 * World position from local offset.
 * @param {*} object
 * @param {number} localOffset
 * @param {*} transformLocal
 * @returns {object}
 */
export function worldPositionFromLocalOffset(object, localOffset = [0, 1, 0.45], transformLocal = null) {
    const offset = Array.isArray(localOffset) ? localOffset : [0, 1, 0.45];
    const local = {
        x: Number(offset[0]) || 0,
        y: Number(offset[1]) || 0,
        z: Number(offset[2]) || 0,
    };
    if (typeof transformLocal === 'function') {
        const point = transformLocal(local);
        return { x: point.x, y: point.y, z: point.z };
    }
    const origin = object?.position || { x: 0, y: 0, z: 0 };
    return {
        x: (origin.x || 0) + local.x,
        y: (origin.y || 0) + local.y,
        z: (origin.z || 0) + local.z,
    };
}

/**
 * Distance3.
 * @param {*} a
 * @param {*} b
 * @returns {*}
 */
export function distance3(a, b) {
    const ax = a?.x || 0;
    const ay = a?.y || 0;
    const az = a?.z || 0;
    const bx = b?.x || 0;
    const by = b?.y || 0;
    const bz = b?.z || 0;
    return Math.hypot(ax - bx, ay - by, az - bz);
}
