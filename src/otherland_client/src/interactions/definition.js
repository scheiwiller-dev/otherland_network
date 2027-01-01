/**
 * Unified interaction-point metadata for placed khets.
 * Schema is Phase-C ready: behavior, emit, and reserved script actions.
 */
import { BEHAVIOR_TYPES, normalizeBehavior } from '../behaviors/definition.js';
import {
    clampLuminosity,
    DEFAULT_EMISSIVE_COLOR,
    DEFAULT_LUMINOSITY,
    isBuiltinEmitEvent,
    normalizeEmissiveColor,
} from './emitEvents.js';

export const INTERACTION_TRIGGERS = ['use', 'proximity_enter', 'proximity_exit'];
export const INTERACTION_ACTION_KINDS = ['behavior', 'emit', 'script'];
export const INTERACTION_BEHAVIOR_TYPES = BEHAVIOR_TYPES.filter((type) => type !== 'none');
export const DEFAULT_INTERACTION_RANGE = 2.0;
export const MIN_INTERACTION_RANGE = 0.5;
export const MAX_INTERACTION_RANGE = 15;
export const DEFAULT_LOCAL_OFFSET = [0, 1, 0.45];
export const MAX_INTERACTION_POINTS = 128;
export const MAX_INTERACTION_LABEL = 80;

function numberOr(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function vec3(value, fallback = DEFAULT_LOCAL_OFFSET) {
    if (Array.isArray(value) && value.length >= 3) {
        return [numberOr(value[0], fallback[0]), numberOr(value[1], fallback[1]), numberOr(value[2], fallback[2])];
    }
    if (value && typeof value === 'object') {
        return [
            numberOr(value.x, fallback[0]),
            numberOr(value.y, fallback[1]),
            numberOr(value.z, fallback[2]),
        ];
    }
    return [...fallback];
}

function text(value, max = 240) {
    return String(value || '').slice(0, max);
}

/** Unwrap a Candid optional Bool (`[]` / `[true]` / plain boolean). Missing means false. */
export function candidOptionalBool(value) {
    if (Array.isArray(value)) return value.length ? Boolean(value[0]) : false;
    if (value == null) return false;
    return Boolean(value);
}

/**
 * To candid optional bool.
 * @param {*} value
 * @returns {Array}
 */
export function toCandidOptionalBool(value) {
    return [Boolean(value)];
}

/**
 * Clamp interaction range.
 * @param {*} value
 * @returns {*}
 */
export function clampInteractionRange(value) {
    return Math.max(MIN_INTERACTION_RANGE, Math.min(MAX_INTERACTION_RANGE, numberOr(value, DEFAULT_INTERACTION_RANGE)));
}

/**
 * Create interaction point id.
 * @returns {*}
 */
export function createInteractionPointId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `ip-${crypto.randomUUID().slice(0, 8)}`;
    }
    return `ip-${Math.random().toString(36).slice(2, 10)}`;
}

function payloadObject(value) {
    if (value == null || value === '') return null;
    if (typeof value === 'string') {
        try {
            const parsed = JSON.parse(value);
            return parsed && typeof parsed === 'object' ? parsed : { value: parsed };
        } catch {
            return { value: text(value, 400) };
        }
    }
    if (typeof value === 'object') return { ...value };
    return { value };
}

function normalizeEmitPayload(input = {}, event = '') {
    const payload = payloadObject(input.payload) || {};
    if (isBuiltinEmitEvent(event) && (event === 'toggle_emissive' || event === 'set_luminosity')) {
        payload.intensity = clampLuminosity(
            input.intensity ?? payload.intensity,
            DEFAULT_LUMINOSITY,
        );
        payload.color = normalizeEmissiveColor(input.color ?? payload.color, DEFAULT_EMISSIVE_COLOR);
        if (input.linkLight != null || payload.linkLight != null) {
            payload.linkLight = input.linkLight ?? payload.linkLight;
        }
    }
    return Object.keys(payload).length ? payload : null;
}

/**
 * Normalize interaction action.
 * @param {object} input
 * @returns {void}
 */
export function normalizeInteractionAction(input = {}) {
    const kind = INTERACTION_ACTION_KINDS.includes(input.kind) ? input.kind : 'behavior';
    if (kind === 'emit') {
        const event = text(input.event, 80);
        return {
            kind: 'emit',
            targetKhetId: text(input.targetKhetId, 80),
            targetGroup: text(input.targetGroup, 40),
            event,
            payload: normalizeEmitPayload(input, event),
        };
    }
    if (kind === 'script') {
        return {
            kind: 'script',
            handler: text(input.handler, 80),
            payload: payloadObject(input.payload),
        };
    }
    const behaviorType = INTERACTION_BEHAVIOR_TYPES.includes(input.behaviorType || input.type)
        ? (input.behaviorType || input.type)
        : 'info_sign';
    const behavior = normalizeBehavior({
        khetId: input.khetId || 'host',
        type: behaviorType,
        doorMotion: input.doorMotion,
        autoCloseMs: input.autoCloseMs,
        lightIds: input.lightIds,
        lightGroup: input.lightGroup,
        seatHeight: input.seatHeight,
        seatFacing: input.seatFacing,
        targetPosition: input.targetPosition,
        targetRotation: input.targetRotation,
        title: input.title,
        text: input.text || input.body,
        trigger: input.behaviorTrigger || input.trigger,
    });
    return {
        kind: 'behavior',
        behaviorType: behavior.type === 'none' ? 'info_sign' : behavior.type,
        doorMotion: behavior.doorMotion,
        autoCloseMs: behavior.autoCloseMs,
        lightIds: behavior.lightIds,
        lightGroup: behavior.lightGroup,
        seatHeight: behavior.seatHeight,
        seatFacing: behavior.seatFacing,
        targetPosition: behavior.targetPosition,
        targetRotation: behavior.targetRotation,
        title: behavior.title,
        text: behavior.text,
        behaviorTrigger: behavior.trigger,
    };
}

/**
 * Default label for action.
 * @param {number} action
 * @returns {string}
 */
export function defaultLabelForAction(action) {
    const normalized = normalizeInteractionAction(action);
    if (normalized.kind === 'emit') {
        if (normalized.event === 'toggle_emissive') return 'Toggle luminosity';
        if (normalized.event === 'set_luminosity') return 'Set luminosity';
        if (normalized.event === 'toggle_light') return 'Toggle light';
        if (normalized.event === 'toggle_door') return 'Toggle door';
        if (normalized.event === 'toggle_visible') return 'Toggle visibility';
        return normalized.event ? `Send ${normalized.event}` : 'Send event';
    }
    if (normalized.kind === 'script') return normalized.handler ? `Run ${normalized.handler}` : 'Run script';
    if (normalized.behaviorType === 'door') return 'Open door';
    if (normalized.behaviorType === 'light_switch') return 'Toggle light';
    if (normalized.behaviorType === 'seat') return 'Sit down';
    if (normalized.behaviorType === 'teleport_pad') return 'Use teleport';
    if (normalized.behaviorType === 'info_sign') return 'Read sign';
    return 'Interact';
}

/**
 * Normalize interaction point.
 * @param {object} input
 * @returns {void}
 */
export function normalizeInteractionPoint(input = {}) {
    const khetId = text(input.khetId, 80);
    const action = normalizeInteractionAction({
        ...(input.action && typeof input.action === 'object' ? input.action : {}),
        khetId,
        kind: input.action?.kind || input.kind,
        behaviorType: input.action?.behaviorType || input.behaviorType,
    });
    const trigger = INTERACTION_TRIGGERS.includes(input.trigger) ? input.trigger : 'use';
    const label = text(input.label, MAX_INTERACTION_LABEL) || defaultLabelForAction(action);
    return {
        id: text(input.id, 40) || createInteractionPointId(),
        khetId,
        label,
        localOffset: vec3(input.localOffset || input.position, DEFAULT_LOCAL_OFFSET),
        range: clampInteractionRange(input.range),
        trigger,
        action,
        persistState: candidOptionalBool(input.persistState),
    };
}

/**
 * Serialize interaction point list.
 * @param {*} list
 * @returns {*}
 */
export function serializeInteractionPointList(list = []) {
    const seen = new Set();
    const out = [];
    for (const item of Array.isArray(list) ? list : []) {
        const point = normalizeInteractionPoint(item);
        if (!point.khetId || !point.id) continue;
        const key = `${point.khetId}:${point.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(point);
        if (out.length >= MAX_INTERACTION_POINTS) break;
    }
    return out;
}

/**
 * Interaction action changes world.
 * @param {number} action
 * @returns {boolean}
 */
export function interactionActionChangesWorld(action) {
    const normalized = normalizeInteractionAction(action);
    if (normalized.kind === 'behavior') {
        return normalized.behaviorType !== 'info_sign';
    }
    return true;
}

/**
 * Interaction point to canister.
 * @param {*} point
 * @returns {object}
 */
export function interactionPointToCanister(point) {
    const item = normalizeInteractionPoint(point);
    const action = item.action;
    return {
        id: item.id,
        khetId: item.khetId,
        prompt: item.label,
        localOffset: item.localOffset,
        range: item.range,
        trigger: item.trigger,
        actionKind: action.kind,
        behaviorType: action.kind === 'behavior' ? action.behaviorType : '',
        doorMotion: action.kind === 'behavior' ? action.doorMotion : 'swing',
        autoCloseMs: action.kind === 'behavior' ? action.autoCloseMs : 0,
        lightIds: action.kind === 'behavior' ? action.lightIds : [],
        lightGroup: action.kind === 'behavior' ? action.lightGroup : '',
        seatHeight: action.kind === 'behavior' ? action.seatHeight : 0.45,
        seatFacing: action.kind === 'behavior' ? action.seatFacing : 0,
        targetPosition: action.kind === 'behavior' ? action.targetPosition : [0, 0, 2],
        targetRotation: action.kind === 'behavior' ? action.targetRotation : [0, 0, 0],
        title: action.kind === 'behavior' ? action.title : '',
        body: action.kind === 'behavior' ? action.text : '',
        behaviorTrigger: action.kind === 'behavior' ? action.behaviorTrigger : 'click',
        targetKhetId: action.kind === 'emit' ? action.targetKhetId : '',
        targetGroup: action.kind === 'emit' ? action.targetGroup : '',
        event: action.kind === 'emit' ? action.event : '',
        handler: action.kind === 'script' ? action.handler : '',
        payloadJson: action.payload ? JSON.stringify(action.payload) : '',
        persistState: toCandidOptionalBool(item.persistState),
    };
}

/**
 * Interaction point from canister.
 * @param {object} raw
 * @returns {*|null}
 */
export function interactionPointFromCanister(raw) {
    if (!raw) return null;
    const kind = INTERACTION_ACTION_KINDS.includes(raw.actionKind) ? raw.actionKind : 'behavior';
    let payload = null;
    if (raw.payloadJson) {
        try { payload = JSON.parse(raw.payloadJson); } catch { payload = { value: String(raw.payloadJson) }; }
    }
    return normalizeInteractionPoint({
        id: raw.id,
        khetId: raw.khetId,
        label: raw.prompt || raw.label,
        localOffset: raw.localOffset,
        range: raw.range,
        trigger: raw.trigger,
        action: {
            kind,
            behaviorType: raw.behaviorType,
            doorMotion: raw.doorMotion,
            autoCloseMs: raw.autoCloseMs,
            lightIds: raw.lightIds,
            lightGroup: raw.lightGroup,
            seatHeight: raw.seatHeight,
            seatFacing: raw.seatFacing,
            targetPosition: raw.targetPosition,
            targetRotation: raw.targetRotation,
            title: raw.title,
            text: raw.body || raw.text,
            behaviorTrigger: raw.behaviorTrigger,
            targetKhetId: raw.targetKhetId,
            targetGroup: raw.targetGroup,
            event: raw.event,
            handler: raw.handler,
            payload,
        },
        persistState: candidOptionalBool(raw.persistState),
    });
}

/**
 * Clone interaction point.
 * @param {*} point
 * @returns {*}
 */
export function cloneInteractionPoint(point) {
    return normalizeInteractionPoint(JSON.parse(JSON.stringify(point || {})));
}
