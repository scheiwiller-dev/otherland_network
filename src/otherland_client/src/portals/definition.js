/**
 * Canonical portal definition: defaults, pose vectors, and serialize/normalize.
 * Door and barrier records share this shape so persist, linking, and runtime stay aligned.
 */
import { normalizeDestinationMode } from './directory.js';
import { normalizePortalWindow } from './gunPlacement.js';

export const PORTAL_RT_SIZE = 512;
export const DEFAULT_OPEN_RANGE = 8;
export const DEFAULT_CLOSE_RANGE = 10;
export const DEFAULT_PORTAL_WIDTH = 1.6;
export const DEFAULT_PORTAL_HEIGHT = 2.4;
export const PORTAL_OPEN_SPEED = 3.2;

function uid(prefix = 'portal') {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `${prefix}-${crypto.randomUUID()}`;
    }
    return `${prefix}-${Math.random().toString(16).slice(2)}`;
}

function vec3(value, fallback = [0, 0, 0]) {
    if (Array.isArray(value) && value.length >= 3) {
        return [Number(value[0]) || 0, Number(value[1]) || 0, Number(value[2]) || 0];
    }
    if (value && typeof value === 'object') {
        return [Number(value.x) || 0, Number(value.y) || 0, Number(value.z) || 0];
    }
    return [...fallback];
}

/**
 * Normalize portal definition.
 * @param {object} raw
 * @returns {void}
 */
export function normalizePortalDefinition(raw = {}) {
    const mode = raw.mode === 'barrier' ? 'barrier' : 'door';
    const openRange = Number.isFinite(Number(raw.openRange)) ? Number(raw.openRange) : DEFAULT_OPEN_RANGE;
    const closeRange = Number.isFinite(Number(raw.closeRange))
        ? Math.max(Number(raw.closeRange), openRange)
        : Math.max(DEFAULT_CLOSE_RANGE, openRange);
    const width = Number(raw.width) > 0 ? Number(raw.width) : DEFAULT_PORTAL_WIDTH;
    const height = Number(raw.height) > 0 ? Number(raw.height) : DEFAULT_PORTAL_HEIGHT;
    const windowArea = normalizePortalWindow(raw, { windowWidth: width, windowHeight: height });
    return {
        id: raw.id || uid(mode),
        mode,
        position: vec3(raw.position, [0, 1.2, 0]),
        rotation: vec3(raw.rotation, [0, 0, 0]),
        width: windowArea.windowWidth,
        height: windowArea.windowHeight,
        windowWidth: windowArea.windowWidth,
        windowHeight: windowArea.windowHeight,
        windowOffset: windowArea.windowOffset,
        hostKhetId: raw.hostKhetId || null,
        openRange,
        closeRange,
        linkedPortalId: raw.linkedPortalId || null,
        targetNodeId: raw.targetNodeId || null,
        targetPortalId: raw.targetPortalId || null,
        targetPose: raw.targetPose || null,
        destinationLabel: raw.destinationLabel || (mode === 'door' ? 'Destination' : 'Realm'),
        destinationMode: normalizeDestinationMode(raw.destinationMode),
        confirmEntry: raw.confirmEntry !== false,
        mobile: Boolean(raw.mobile),
        expiresAt: Number(raw.expiresAt) || 0,
        durationMs: Number(raw.durationMs) > 0 ? Number(raw.durationMs) : 60000,
    };
}

/**
 * Serialize portal.
 * @param {*} portal
 * @returns {*}
 */
export function serializePortal(portal) {
    const def = portal?.definition || portal;
    return normalizePortalDefinition(def);
}

export { uid, vec3 };
