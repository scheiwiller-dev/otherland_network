import { atmosphereFromCanister, normalizeAtmosphere } from './atmosphere.js';
import { applyEnvironmentSettings, persistAndApplyEnvironment } from './environment.js';
import { loadTreehouseEnvironment, saveTreehouseEnvironment } from '../storage/treehouseStore.js';

/**
 * Load atmosphere for node.
 * @param {object} options Fields: nodeType, storage, peerAtmosphere, getActor.
 * @returns {Promise<void>}
 */
export async function loadAtmosphereForNode({
    nodeType,
    storage = globalThis.localStorage,
    peerAtmosphere = null,
    getActor = null,
} = {}) {
    if (nodeType === 0) return normalizeAtmosphere(loadTreehouseEnvironment(storage));
    if (nodeType === 1) return normalizeAtmosphere(peerAtmosphere || {});
    if (typeof getActor === 'function') {
        try {
            const actor = await getActor();
            if (actor?.getAtmosphere) {
                const remote = await actor.getAtmosphere();
                const value = Array.isArray(remote) ? remote[0] : remote;
                if (value) return atmosphereFromCanister(value);
            }
        } catch {
            return normalizeAtmosphere();
        }
    }
    return normalizeAtmosphere();
}

/**
 * Persist atmosphere for node.
 * @param {object} settings
 * @param {object} options Fields: nodeType, canBuild, storage, getActor.
 * @returns {Promise<void>}
 */
export async function persistAtmosphereForNode(settings, {
    nodeType,
    canBuild = false,
    storage = globalThis.localStorage,
    getActor = null,
} = {}) {
    const env = normalizeAtmosphere(settings);
    applyEnvironmentSettings(env);
    try {
        const { online } = await import('../network/peermesh.js');
        online?.send?.('atmosphere', env);
    } catch { /* peer sync is best-effort */ }
    if (nodeType === 0) {
        saveTreehouseEnvironment(env, storage);
        return { ok: true, atmosphere: env };
    }
    const canWriteNode = nodeType === 2 || (nodeType === 3 && canBuild);
    if (!canWriteNode) return { ok: true, atmosphere: env, skipped: true };
    if (typeof getActor !== 'function') return { ok: false, error: 'Not connected to a node' };
    try {
        const actor = await getActor();
        if (!actor?.setAtmosphere) return { ok: false, error: 'This node cannot store atmosphere yet.' };
        const result = await actor.setAtmosphere(env);
        if (result && typeof result === 'object' && 'err' in result) {
            return { ok: false, error: result.err };
        }
        return { ok: true, atmosphere: env };
    } catch (error) {
        return { ok: false, error: error?.message || 'Failed to save atmosphere' };
    }
}

/**
 * Persist treehouse atmosphere.
 * @param {object} settings
 * @param {*} storage
 * @returns {*}
 */
export function persistTreehouseAtmosphere(settings, storage) {
    return persistAndApplyEnvironment(normalizeAtmosphere(settings), storage);
}
