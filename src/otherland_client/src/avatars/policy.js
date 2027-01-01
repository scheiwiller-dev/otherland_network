/** World avatar policy: who may enter, and with which avatars. */

export const AVATAR_MODE_WORLD_ONLY = 'world_only';
export const AVATAR_MODE_ALLOW_CUSTOM = 'allow_custom';
export const VIEWER_AVATAR_ID = 'viewer';
export const CUSTOM_AVATAR_PREFIX = 'custom:';

export const DEFAULT_AVATAR_POLICY = Object.freeze({
    mode: AVATAR_MODE_ALLOW_CUSTOM,
    allowViewerOnly: true,
});

/**
 * Normalize avatar mode.
 * @param {*} value
 * @returns {*}
 */
export function normalizeAvatarMode(value) {
    return value === AVATAR_MODE_WORLD_ONLY ? AVATAR_MODE_WORLD_ONLY : AVATAR_MODE_ALLOW_CUSTOM;
}

/** Accept canister records, peer config, or legacy `freeAvatarChoice`. */
export function normalizeAvatarPolicy(input = {}) {
    const source = input && typeof input === 'object' ? input : {};
    let mode = source.mode ?? source.avatarMode;
    if (mode == null && source.freeAvatarChoice === false) {
        mode = AVATAR_MODE_WORLD_ONLY;
    }
    const allowViewerOnly = source.allowViewerOnly !== false && source.allowViewerOnly !== 0;
    return {
        mode: normalizeAvatarMode(mode),
        allowViewerOnly,
    };
}

/**
 * Policy from canister.
 * @param {*} value
 * @returns {object}
 */
export function policyFromCanister(value) {
    if (value == null) return { ...DEFAULT_AVATAR_POLICY };
    const record = Array.isArray(value) ? value[0] : value;
    if (!record || typeof record !== 'object') return { ...DEFAULT_AVATAR_POLICY };
    return normalizeAvatarPolicy(record);
}

/**
 * Policy allows custom.
 * @param {number} policy
 * @returns {*}
 */
export function policyAllowsCustom(policy) {
    return normalizeAvatarPolicy(policy).mode === AVATAR_MODE_ALLOW_CUSTOM;
}

/**
 * Return whether viewer avatar id.
 * @param {string} avatarId
 * @returns {boolean}
 */
export function isViewerAvatarId(avatarId) {
    return avatarId === VIEWER_AVATAR_ID || avatarId === '' || avatarId == null;
}

/**
 * Custom avatar sync id.
 * @param {string} customId
 * @returns {string}
 */
export function customAvatarSyncId(customId) {
    const id = String(customId || '').trim();
    if (!id) return '';
    return id.startsWith(CUSTOM_AVATAR_PREFIX) ? id : `${CUSTOM_AVATAR_PREFIX}${id}`;
}

/**
 * Custom id from sync id.
 * @param {string} avatarId
 * @returns {*}
 */
export function customIdFromSyncId(avatarId) {
    const text = String(avatarId || '');
    return text.startsWith(CUSTOM_AVATAR_PREFIX) ? text.slice(CUSTOM_AVATAR_PREFIX.length) : '';
}

/**
 * Return whether custom avatar sync id.
 * @param {string} avatarId
 * @returns {boolean}
 */
export function isCustomAvatarSyncId(avatarId) {
    return String(avatarId || '').startsWith(CUSTOM_AVATAR_PREFIX);
}

/**
 * Worlds with no usable avatar always stay enterable as Viewer-only,
 * even when the owner turned the toggle off.
 */
export function resolveJoinPolicy(policy, { standardCount = 0, customCount = 0 } = {}) {
    const next = normalizeAvatarPolicy(policy);
    const usable = standardCount + (policyAllowsCustom(next) ? customCount : 0);
    if (usable === 0) {
        return { ...next, allowViewerOnly: true, forcedViewerFallback: true };
    }
    return { ...next, forcedViewerFallback: false };
}

/**
 * Policy to canister.
 * @param {number} policy
 * @returns {object}
 */
export function policyToCanister(policy) {
    const next = normalizeAvatarPolicy(policy);
    return {
        mode: next.mode,
        allowViewerOnly: next.allowViewerOnly,
    };
}

/**
 * Policy to peer config.
 * @param {number} policy
 * @returns {object}
 */
export function policyToPeerConfig(policy) {
    const next = normalizeAvatarPolicy(policy);
    return {
        avatarMode: next.mode,
        allowViewerOnly: next.allowViewerOnly,
        freeAvatarChoice: next.mode === AVATAR_MODE_ALLOW_CUSTOM,
    };
}
