/** Compact interactive-behavior metadata for placed khets. */

export const BEHAVIOR_TYPES = ['none', 'door', 'light_switch', 'seat', 'teleport_pad', 'info_sign'];
export const MAX_BEHAVIORS = 64;

function numberOr(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function vec3(value, fallback = [0, 0, 0]) {
    if (Array.isArray(value) && value.length >= 3) {
        return [numberOr(value[0], fallback[0]), numberOr(value[1], fallback[1]), numberOr(value[2], fallback[2])];
    }
    return [...fallback];
}

function text(value, max = 240) {
    return String(value || '').slice(0, max);
}

/**
 * Normalize behavior.
 * @param {object} input
 * @returns {void}
 */
export function normalizeBehavior(input = {}) {
    const type = BEHAVIOR_TYPES.includes(input.type) ? input.type : 'none';
    const lightIds = Array.isArray(input.lightIds)
        ? input.lightIds.map((id) => text(id, 80)).filter(Boolean).slice(0, 16)
        : String(input.lightIds || '')
            .split(',')
            .map((id) => text(id.trim(), 80))
            .filter(Boolean)
            .slice(0, 16);
    return {
        khetId: text(input.khetId, 80),
        type,
        doorMotion: input.doorMotion === 'slide' ? 'slide' : 'swing',
        autoCloseMs: Math.max(0, Math.min(60000, numberOr(input.autoCloseMs, 0))),
        lightIds,
        lightGroup: text(input.lightGroup, 40),
        seatHeight: Math.max(0.1, Math.min(2, numberOr(input.seatHeight, 0.45))),
        seatFacing: numberOr(input.seatFacing, 0),
        targetPosition: vec3(input.targetPosition, [0, 0, 2]),
        targetRotation: vec3(input.targetRotation, [0, 0, 0]),
        title: text(input.title, 80),
        text: text(input.text, 400),
        trigger: input.trigger === 'step' ? 'step' : 'click',
    };
}

/**
 * Serialize behavior list.
 * @param {*} list
 * @returns {*}
 */
export function serializeBehaviorList(list = []) {
    const seen = new Set();
    const out = [];
    for (const item of Array.isArray(list) ? list : []) {
        const behavior = normalizeBehavior(item);
        if (!behavior.khetId || behavior.type === 'none' || seen.has(behavior.khetId)) continue;
        seen.add(behavior.khetId);
        out.push(behavior);
        if (out.length >= MAX_BEHAVIORS) break;
    }
    return out;
}

/**
 * Behavior changes world.
 * @param {string} type
 * @returns {*}
 */
export function behaviorChangesWorld(type) {
    return type === 'door' || type === 'light_switch' || type === 'seat' || type === 'teleport_pad';
}

/**
 * Behavior to canister.
 * @param {*} behavior
 * @returns {object}
 */
export function behaviorToCanister(behavior) {
    const item = normalizeBehavior(behavior);
    return {
        khetId: item.khetId,
        kind: item.type,
        doorMotion: item.doorMotion,
        autoCloseMs: item.autoCloseMs,
        lightIds: item.lightIds,
        lightGroup: item.lightGroup,
        seatHeight: item.seatHeight,
        seatFacing: item.seatFacing,
        targetPosition: item.targetPosition,
        targetRotation: item.targetRotation,
        title: item.title,
        body: item.text,
        trigger: item.trigger,
    };
}

/**
 * Behavior from canister.
 * @param {object} raw
 * @returns {*|null}
 */
export function behaviorFromCanister(raw) {
    if (!raw) return null;
    return normalizeBehavior({
        khetId: raw.khetId,
        type: raw.kind || raw.type,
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
        trigger: raw.trigger,
    });
}
