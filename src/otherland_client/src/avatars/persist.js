/** Load and save world avatar policy plus the standard avatar list. */

import {
    loadTreehouseAvatarPolicy,
    loadTreehouseStandardAvatars,
    saveTreehouseAvatarPolicy,
    saveTreehouseStandardAvatars,
} from '../storage/treehouseStore.js';
import { normalizeAvatarPolicy, policyFromCanister, policyToCanister } from './policy.js';
import {
    normalizeStandardAvatarList,
    standardAvatarsFromCanister,
    standardAvatarToCanister,
} from './standardList.js';

function canWriteWorld({ nodeType, canBuild }) {
    return nodeType === 0 || nodeType === 2 || (nodeType === 3 && canBuild);
}

/**
 * Load world avatar config.
 * @param {object} options Fields: nodeType, storage, peerConfig, getActor.
 * @returns {Promise<void>}
 */
export async function loadWorldAvatarConfig({
    nodeType,
    storage = globalThis.localStorage,
    peerConfig = null,
    getActor = null,
} = {}) {
    if (nodeType === 0) {
        return {
            policy: normalizeAvatarPolicy(loadTreehouseAvatarPolicy(storage) || {}),
            standardAvatars: normalizeStandardAvatarList(loadTreehouseStandardAvatars(storage)),
        };
    }
    if (nodeType === 1) {
        return {
            policy: normalizeAvatarPolicy(peerConfig || {}),
            standardAvatars: normalizeStandardAvatarList(peerConfig?.standardAvatars || []),
        };
    }
    if (typeof getActor === 'function') {
        try {
            const actor = await getActor();
            let policy = normalizeAvatarPolicy();
            let standardAvatars = [];
            if (actor?.getAvatarPolicy) {
                policy = policyFromCanister(await actor.getAvatarPolicy());
            }
            if (actor?.getStandardAvatars) {
                standardAvatars = standardAvatarsFromCanister(await actor.getStandardAvatars());
            }
            return { policy, standardAvatars };
        } catch {
            return { policy: normalizeAvatarPolicy(), standardAvatars: [] };
        }
    }
    return { policy: normalizeAvatarPolicy(), standardAvatars: [] };
}

/**
 * Persist world avatar policy.
 * @param {number} policy
 * @param {object} options Fields: nodeType, canBuild, storage, getActor.
 * @returns {Promise<void>}
 */
export async function persistWorldAvatarPolicy(policy, {
    nodeType,
    canBuild = false,
    storage = globalThis.localStorage,
    getActor = null,
} = {}) {
    const next = policyToCanister(policy);
    if (nodeType === 0) {
        saveTreehouseAvatarPolicy(next, storage);
        return { ok: true, policy: normalizeAvatarPolicy(next) };
    }
    if (!canWriteWorld({ nodeType, canBuild })) {
        return { ok: true, policy: normalizeAvatarPolicy(next), skipped: true };
    }
    if (typeof getActor !== 'function') return { ok: false, error: 'Not connected to a node' };
    try {
        const actor = await getActor();
        if (!actor?.setAvatarPolicy) return { ok: false, error: 'This node cannot store avatar policy yet.' };
        const result = await actor.setAvatarPolicy(next);
        if (result && typeof result === 'object' && 'err' in result) {
            return { ok: false, error: result.err };
        }
        return { ok: true, policy: normalizeAvatarPolicy(next) };
    } catch (error) {
        return { ok: false, error: error?.message || 'Failed to save avatar policy' };
    }
}

/**
 * Persist world standard avatars.
 * @param {Array} avatars
 * @param {object} options Fields: nodeType, canBuild, storage, getActor.
 * @returns {Promise<void>}
 */
export async function persistWorldStandardAvatars(avatars, {
    nodeType,
    canBuild = false,
    storage = globalThis.localStorage,
    getActor = null,
} = {}) {
    const next = normalizeStandardAvatarList(avatars);
    if (nodeType === 0) {
        saveTreehouseStandardAvatars(next, storage);
        return { ok: true, standardAvatars: next };
    }
    if (!canWriteWorld({ nodeType, canBuild })) {
        return { ok: true, standardAvatars: next, skipped: true };
    }
    if (typeof getActor !== 'function') return { ok: false, error: 'Not connected to a node' };
    try {
        const actor = await getActor();
        if (!actor?.setStandardAvatars) return { ok: false, error: 'This node cannot store standard avatars yet.' };
        const payload = next.map(standardAvatarToCanister).filter(Boolean);
        const result = await actor.setStandardAvatars(payload);
        if (result && typeof result === 'object' && 'err' in result) {
            return { ok: false, error: result.err };
        }
        return { ok: true, standardAvatars: next };
    } catch (error) {
        return { ok: false, error: error?.message || 'Failed to save standard avatars' };
    }
}
