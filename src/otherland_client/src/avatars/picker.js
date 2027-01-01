/** Join-world avatar picker options, last-pick memory, and fallbacks. */

import {
    VIEWER_AVATAR_ID,
    customAvatarSyncId,
    isCustomAvatarSyncId,
    isViewerAvatarId,
    policyAllowsCustom,
    resolveJoinPolicy,
} from './policy.js';
import { resolveWorldStandardAvatars } from './standardList.js';
import { normalizeCustomAvatarState } from './customStore.js';

export const LAST_AVATAR_PICK_KEY = 'lastAvatarPick';

/**
 * World pick key.
 * @param {object} options Fields: nodeType, nodeId.
 * @returns {void}
 */
export function worldPickKey({ nodeType = 0, nodeId = 'TreeHouse' } = {}) {
    return `${Number(nodeType) || 0}:${String(nodeId || 'TreeHouse')}`;
}

/**
 * Normalize avatar pick.
 * @param {object} input
 * @returns {object}
 */
export function normalizeAvatarPick(input) {
    if (!input || typeof input !== 'object') return null;
    const kind = input.kind === 'custom' || input.kind === 'viewer' || input.kind === 'standard'
        ? input.kind
        : null;
    if (!kind) return null;
    if (kind === 'viewer') return { kind: 'viewer', id: VIEWER_AVATAR_ID };
    const id = String(input.id || '').trim();
    if (!id) return null;
    return { kind, id };
}

/**
 * Pick sync id.
 * @param {*} pick
 * @returns {*|null}
 */
export function pickSyncId(pick) {
    const next = normalizeAvatarPick(pick);
    if (!next) return null;
    if (next.kind === 'viewer') return VIEWER_AVATAR_ID;
    if (next.kind === 'custom') return customAvatarSyncId(next.id);
    return next.id;
}

/**
 * Pick from sync id.
 * @param {string} avatarId
 * @param {object} options Fields: standardAvatars, customAvatars.
 * @returns {void}
 */
export function pickFromSyncId(avatarId, { standardAvatars = [], customAvatars = [] } = {}) {
    if (isViewerAvatarId(avatarId) && avatarId === VIEWER_AVATAR_ID) {
        return { kind: 'viewer', id: VIEWER_AVATAR_ID };
    }
    if (isCustomAvatarSyncId(avatarId)) {
        const id = String(avatarId).slice('custom:'.length);
        return customAvatars.some((item) => item.id === id) ? { kind: 'custom', id } : null;
    }
    const id = String(avatarId || '').trim();
    if (!id) return null;
    if (standardAvatars.some((item) => item.id === id || item.khetId === id)) {
        return { kind: 'standard', id };
    }
    return null;
}

/**
 * Build join picker options.
 * @param {object} options Fields: policy, standardAvatars, customState, worldKhets.
 * @returns {void}
 */
export function buildJoinPickerOptions({
    policy,
    standardAvatars = [],
    customState = {},
    worldKhets = {},
} = {}) {
    const standards = resolveWorldStandardAvatars(standardAvatars, worldKhets);
    const custom = normalizeCustomAvatarState(customState);
    const resolved = resolveJoinPolicy(policy, {
        standardCount: standards.length,
        customCount: custom.avatars.length,
    });
    const showCustom = policyAllowsCustom(resolved);
    const options = [];
    for (const avatar of standards) {
        options.push({
            kind: 'standard',
            id: avatar.id,
            name: avatar.name,
            libraryId: avatar.libraryId,
            khetId: avatar.khetId,
            hash: avatar.hash,
        });
    }
    if (showCustom) {
        for (const avatar of custom.avatars) {
            options.push({
                kind: 'custom',
                id: avatar.id,
                name: avatar.name,
                libraryId: avatar.libraryId,
                hash: avatar.hash,
                isDefault: avatar.id === custom.defaultId,
            });
        }
    }
    if (resolved.allowViewerOnly) {
        options.push({
            kind: 'viewer',
            id: VIEWER_AVATAR_ID,
            name: 'Viewer Only (No Avatar)',
        });
    }
    return {
        policy: resolved,
        standards,
        customs: showCustom ? custom.avatars : [],
        customHint: showCustom && custom.avatars.length === 0
            ? 'No custom avatars saved yet. Add one in Profile from your Library.'
            : '',
        options,
        showCustom,
    };
}

/**
 * Return whether pick allowed.
 * @param {*} pick
 * @param {object} options
 * @returns {boolean}
 */
export function isPickAllowed(pick, options) {
    const next = normalizeAvatarPick(pick);
    if (!next) return false;
    return (options || []).some((option) => option.kind === next.kind && option.id === next.id);
}

/**
 * Resolve remembered pick.
 * @param {*} lastPick
 * @param {object} options
 * @param {*} customState
 * @returns {void}
 */
export function resolveRememberedPick(lastPick, options, customState = {}) {
    if (isPickAllowed(lastPick, options)) return normalizeAvatarPick(lastPick);
    const custom = normalizeCustomAvatarState(customState);
    if (custom.defaultId) {
        const fallback = { kind: 'custom', id: custom.defaultId };
        if (isPickAllowed(fallback, options)) return fallback;
    }
    const firstStandard = (options || []).find((option) => option.kind === 'standard');
    if (firstStandard) return { kind: 'standard', id: firstStandard.id };
    const viewer = (options || []).find((option) => option.kind === 'viewer');
    if (viewer) return { kind: 'viewer', id: VIEWER_AVATAR_ID };
    return (options || [])[0] ? { kind: options[0].kind, id: options[0].id } : { kind: 'viewer', id: VIEWER_AVATAR_ID };
}

/**
 * Load last avatar pick.
 * @param {number} worldKey
 * @param {*} storage
 * @returns {*|null}
 * Side effect: Reads or writes browser storage.
 */
export function loadLastAvatarPick(worldKey, storage = globalThis.localStorage) {
    if (!storage?.getItem) return null;
    try {
        const parsed = JSON.parse(storage.getItem(LAST_AVATAR_PICK_KEY) || '{}');
        if (!parsed || typeof parsed !== 'object') return null;
        return normalizeAvatarPick(parsed[worldKey]);
    } catch {
        return null;
    }
}

/**
 * Save last avatar pick.
 * @param {number} worldKey
 * @param {*} pick
 * @param {*} storage
 * @returns {*}
 * Side effect: Reads or writes browser storage.
 */
export function saveLastAvatarPick(worldKey, pick, storage = globalThis.localStorage) {
    const next = normalizeAvatarPick(pick);
    if (!storage?.setItem || !worldKey || !next) return next;
    let parsed = {};
    try {
        parsed = JSON.parse(storage.getItem(LAST_AVATAR_PICK_KEY) || '{}') || {};
    } catch {
        parsed = {};
    }
    parsed[worldKey] = next;
    storage.setItem(LAST_AVATAR_PICK_KEY, JSON.stringify(parsed));
    return next;
}

/**
 * Return whether skip picker.
 * @param {object} options
 * @param {*} remembered
 * @param {object} options Fields: remember.
 * @returns {boolean}
 */
export function shouldSkipPicker(options, remembered, { remember = true } = {}) {
    return Boolean(remember && remembered && isPickAllowed(remembered, options) && (options || []).length > 0);
}
