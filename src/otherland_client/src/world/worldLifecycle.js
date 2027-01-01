/** World live / ejecting / editing helpers shared by TreeHouse and user nodes. */

export const WORLD_PHASE = {
    LIVE: 'live',
    EJECTING: 'ejecting',
    EDITING: 'editing',
};

export const GRACE_MINUTES = [1, 2, 5, 15, 30, 60];

/**
 * Default lifecycle.
 * @returns {object}
 */
export function defaultLifecycle() {
    return { phase: WORLD_PHASE.LIVE, ejectAt: 0 };
}

/**
 * Phase key.
 * @param {*} phase
 * @returns {*}
 */
export function phaseKey(phase) {
    if (!phase) return WORLD_PHASE.LIVE;
    if (typeof phase === 'string') {
        const key = phase.replace(/^#/, '').toLowerCase();
        if (key === WORLD_PHASE.EJECTING || key === WORLD_PHASE.EDITING) return key;
        return WORLD_PHASE.LIVE;
    }
    if (typeof phase === 'object') {
        if ('ejecting' in phase) return WORLD_PHASE.EJECTING;
        if ('editing' in phase) return WORLD_PHASE.EDITING;
    }
    return WORLD_PHASE.LIVE;
}

/**
 * Normalize lifecycle.
 * @param {object} raw
 * @returns {object}
 */
export function normalizeLifecycle(raw) {
    if (!raw || typeof raw !== 'object') return defaultLifecycle();
    const phase = phaseKey(raw.phase ?? raw[0] ?? raw);
    const ejectAt = Number(raw.ejectAt ?? raw[1] ?? 0) || 0;
    return { phase, ejectAt };
}

/**
 * Grace ms.
 * @param {Array} minutes
 * @returns {number}
 */
export function graceMs(minutes) {
    const value = Number(minutes);
    if (!GRACE_MINUTES.includes(value)) return 0;
    return value * 60 * 1000;
}

/**
 * Grace ns.
 * @param {Array} minutes
 * @returns {*}
 */
export function graceNs(minutes) {
    return BigInt(graceMs(minutes)) * 1_000_000n;
}

/**
 * Remaining ms.
 * @param {*} lifecycle
 * @param {*} now
 * @returns {number}
 */
export function remainingMs(lifecycle, now = Date.now()) {
    const state = normalizeLifecycle(lifecycle);
    if (state.phase !== WORLD_PHASE.EJECTING) return 0;
    return Math.max(0, state.ejectAt - now);
}

/**
 * Settle lifecycle.
 * @param {*} lifecycle
 * @param {object} options Fields: now, liveCount.
 * @returns {void}
 */
export function settleLifecycle(lifecycle, { now = Date.now(), liveCount = 0 } = {}) {
    const state = normalizeLifecycle(lifecycle);
    if (state.phase !== WORLD_PHASE.EJECTING) return state;
    if (now >= state.ejectAt || liveCount <= 0) {
        return { phase: WORLD_PHASE.EDITING, ejectAt: 0 };
    }
    return state;
}

/**
 * Live join allowed.
 * @param {*} lifecycle
 * @returns {*}
 */
export function liveJoinAllowed(lifecycle) {
    return normalizeLifecycle(lifecycle).phase === WORLD_PHASE.LIVE;
}

/**
 * Live join block message.
 * @param {*} lifecycle
 * @returns {string}
 */
export function liveJoinBlockMessage(lifecycle) {
    const phase = normalizeLifecycle(lifecycle).phase;
    if (phase === WORLD_PHASE.EDITING) {
        return 'This world is in Maintenance. Live visitors cannot join until an Owner or Administrator brings it back Online.';
    }
    if (phase === WORLD_PHASE.EJECTING) {
        return 'This world is entering maintenance. New live visitors cannot join during the countdown.';
    }
    return '';
}

/**
 * Format grace duration.
 * @param {Array} minutes
 * @param {Array} overrideSeconds
 * @returns {*}
 */
export function formatGraceDuration(minutes, overrideSeconds = 0) {
    const seconds = Number(overrideSeconds);
    if (Number.isFinite(seconds) && seconds > 0) {
        const whole = Math.round(seconds);
        return `${whole} second${whole === 1 ? '' : 's'}`;
    }
    const value = Number(minutes) || 0;
    return `${value} minute${value === 1 ? '' : 's'}`;
}

/** What a live visitor should do after a lifecycle poll or PeerJS update. Hosts stay to edit. */
export function visitorMaintenanceAction(lifecycle, { inWorld = false, canStay = false, now = Date.now() } = {}) {
    if (!inWorld || canStay) return 'stay';
    const state = normalizeLifecycle(lifecycle);
    if (state.phase === WORLD_PHASE.EDITING) return 'eject';
    if (state.phase === WORLD_PHASE.EJECTING && remainingMs(state, now) <= 0) return 'eject';
    if (state.phase === WORLD_PHASE.EJECTING) return 'countdown';
    return 'stay';
}

/**
 * Format countdown.
 * @param {Array} ms
 * @returns {*}
 */
export function formatCountdown(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Candid lifecycle.
 * @param {*} lifecycle
 * @returns {object}
 */
export function candidLifecycle(lifecycle) {
    const state = normalizeLifecycle(lifecycle);
    const phase = state.phase === WORLD_PHASE.EJECTING
        ? { ejecting: null }
        : state.phase === WORLD_PHASE.EDITING
            ? { editing: null }
            : { live: null };
    return {
        phase,
        ejectAt: BigInt(Math.trunc(state.ejectAt || 0)),
    };
}

/**
 * Lifecycle from canister.
 * @param {object} raw
 * @returns {*}
 */
export function lifecycleFromCanister(raw) {
    if (!raw) return defaultLifecycle();
    const ejectAtNs = raw.ejectAt ?? 0;
    const ejectAtMs = typeof ejectAtNs === 'bigint'
        ? Number(ejectAtNs / 1_000_000n)
        : Number(ejectAtNs) > 1e15
            ? Math.floor(Number(ejectAtNs) / 1e6)
            : Number(ejectAtNs) || 0;
    return normalizeLifecycle({ phase: raw.phase, ejectAt: ejectAtMs });
}
