/**
 * Two-tier living-world persistence.
 * persistState:false stays PeerJS-only. persistState:true hydrates on load,
 * writes TreeHouse localStorage immediately, and batches user_node updates.
 */
import { nodeSettings } from '../runtime/nodeState.js';
import { createLogger } from '../utils/logger.js';
import { isPermanentError, withCanisterRetry, withRetry } from '../utils/retry.js';
import {
    clearTopBarProgress,
    showTopBarError,
    showTopBarProgress,
} from '../ui/topBarStatus.js';
import {
    loadTreehouseWorldState,
    saveTreehouseWorldState,
} from '../storage/treehouseStore.js';
import {
    dropWorldStateKhet,
    mergeWorldStateEntries,
    objectStateFromWorldState,
    serializeWorldStateList,
    worldStateFromCanister,
    worldStateFromObjectState,
    worldStateToCanister,
} from './worldState.js';

const log = createLogger('interactions/worldStateRuntime');

export const WORLD_STATE_FLUSH_MS = 1800;
export const WORLD_STATE_FLUSH_RETRY_LIMIT = 4;

function isTreehouseHost(nodeType = nodeSettings.nodeType) {
    return nodeType === 0;
}

function isTreehouseGuest(nodeType = nodeSettings.nodeType) {
    return nodeType === 1;
}

function isUserNode(nodeType = nodeSettings.nodeType) {
    return nodeType === 2 || nodeType === 3;
}

class WorldStateRuntime {
    constructor() {
        this.entries = [];
        this.dirty = new Map();
        this.flushTimer = null;
        this.flushMs = WORLD_STATE_FLUSH_MS;
        this.nodeWrites = 0;
        this.storageWrites = 0;
        this.lastFlush = null;
        this.hydrated = false;
        this.flushRetryCount = 0;
        this.flushRetryLimit = WORLD_STATE_FLUSH_RETRY_LIMIT;
    }

    snapshot() {
        return serializeWorldStateList(this.entries);
    }

    customVarsFor(khetId) {
        const entry = this.entries.find((item) => item.khetId === khetId);
        return entry ? Object.fromEntries(entry.customVars || []) : {};
    }

    resetMemory() {
        this.entries = [];
        this.dirty.clear();
        this.clearTimer();
        this.hydrated = false;
        this.flushRetryCount = 0;
    }

    clearTimer() {
        if (this.flushTimer) {
            clearTimeout(this.flushTimer);
            this.flushTimer = null;
        }
    }

    replaceAll(list) {
        this.entries = serializeWorldStateList(list);
        return this.snapshot();
    }

    async load({
        nodeType = nodeSettings.nodeType,
        storage = globalThis.localStorage,
        peerWorldState = [],
        getActor = null,
    } = {}) {
        if (isTreehouseHost(nodeType)) {
            this.replaceAll(loadTreehouseWorldState(storage));
        } else if (isTreehouseGuest(nodeType)) {
            this.replaceAll(peerWorldState);
        } else if (isUserNode(nodeType) && typeof getActor === 'function') {
            try {
                showTopBarProgress({ id: 'worldstate', label: 'Syncing world state…' });
                const actor = await getActor();
                if (actor?.getWorldState) {
                    const remote = await withRetry(() => actor.getWorldState());
                    this.replaceAll((remote || []).map(worldStateFromCanister));
                } else {
                    this.replaceAll([]);
                }
                clearTopBarProgress('worldstate');
            } catch (error) {
                log.debug('Could not load user_node worldState', error);
                clearTopBarProgress('worldstate');
                showTopBarError('Could not load world state.');
                this.replaceAll([]);
            }
        } else {
            this.replaceAll(peerWorldState);
        }
        this.hydrated = true;
        return this.snapshot();
    }

    async restoreLiveSceneDefaults() {
        try {
            const { interactionEmitRuntime } = await import('./emitRuntime.js');
            await interactionEmitRuntime.restoreAuthoredDefaults();
        } catch (error) {
            log.debug('Could not restore emit runtime visuals', error);
        }
        try {
            const { behaviorRuntime } = await import('../runtime/behaviors.js');
            behaviorRuntime.resetToAuthoredDefaults?.();
        } catch { /* behaviors may not be ready */ }
    }

    async applyToScene(list = this.entries) {
        const entries = serializeWorldStateList(list);
        if (!entries.length) return [];
        const emitStates = entries.map((entry) => ({
            khetId: entry.khetId,
            ...objectStateFromWorldState(entry),
        }));
        try {
            const { interactionEmitRuntime } = await import('./emitRuntime.js');
            interactionEmitRuntime.applyStates(emitStates);
        } catch (error) {
            log.debug('Could not apply worldState to emit runtime', error);
        }
        try {
            const { behaviorRuntime } = await import('../runtime/behaviors.js');
            behaviorRuntime.applyStates(entries.map((entry) => ({
                khetId: entry.khetId,
                open: Boolean(entry.open),
                on: entry.lightOn !== false,
            })));
        } catch { /* behaviors may not be ready */ }
        return emitStates;
    }

    captureKhet(khetId, extras = {}) {
        if (!khetId) return null;
        let state = {};
        try {
            // Lazy read so tests can stub emitRuntime without a cycle.
            const runtime = extras.emitRuntime;
            if (runtime?.stateFor) state = { ...runtime.stateFor(khetId) };
        } catch { /* ignore */ }
        try {
            const behaviorState = extras.behaviorRuntime?.states?.get?.(khetId);
            if (behaviorState) {
                if (behaviorState.open != null) state.doorOpen = Boolean(behaviorState.open);
                if (behaviorState.on != null) state.lightOn = behaviorState.on !== false;
            }
        } catch { /* ignore */ }
        const entry = worldStateFromObjectState(khetId, state, extras);
        this.entries = mergeWorldStateEntries(this.entries, [entry]);
        this.dirty.set(khetId, entry);
        return entry;
    }

    async notePersistentChange({
        khetIds = [],
        persistState = false,
        fromRemote = false,
        customVars = null,
        emitRuntime = null,
        behaviorRuntime = null,
        nodeType = nodeSettings.nodeType,
        storage = globalThis.localStorage,
        getActor = null,
        canInteract = nodeSettings.canInteract,
    } = {}) {
        if (!persistState) return { persisted: false, reason: 'ephemeral' };
        if (canInteract === false) return { persisted: false, reason: 'canInteract' };
        if (fromRemote && !isTreehouseHost(nodeType)) {
            return { persisted: false, reason: 'remote' };
        }
        const ids = [...new Set((khetIds || []).filter(Boolean))];
        if (!ids.length) return { persisted: false, reason: 'no-targets' };
        let runtime = emitRuntime;
        if (!runtime) {
            try {
                runtime = (await import('./emitRuntime.js')).interactionEmitRuntime;
            } catch { runtime = null; }
        }
        let behaviors = behaviorRuntime;
        if (!behaviors) {
            try {
                behaviors = (await import('../runtime/behaviors.js')).behaviorRuntime;
            } catch { behaviors = null; }
        }
        for (const khetId of ids) {
            this.captureKhet(khetId, { emitRuntime: runtime, behaviorRuntime: behaviors, customVars });
        }
        if (isTreehouseGuest(nodeType)) {
            // The host owns TreeHouse persistence; guests only broadcast PeerJS.
            return { persisted: false, reason: 'treehouse-guest', entries: this.snapshot() };
        }
        if (isTreehouseHost(nodeType)) {
            this.saveLocal(storage);
            return { persisted: true, backend: 'treehouse', entries: this.snapshot() };
        }
        if (isUserNode(nodeType)) {
            this.scheduleFlush({ getActor });
            return { persisted: true, backend: 'user_node', queued: true, entries: this.snapshot() };
        }
        return { persisted: false, reason: 'unsupported-node' };
    }

    saveLocal(storage = globalThis.localStorage) {
        saveTreehouseWorldState(this.snapshot(), storage);
        this.storageWrites += 1;
        this.dirty.clear();
        return this.snapshot();
    }

    scheduleFlush({ getActor = null } = {}) {
        this.pendingGetActor = getActor || this.pendingGetActor;
        this.clearTimer();
        this.flushTimer = setTimeout(() => {
            this.flushTimer = null;
            this.flush({ getActor: this.pendingGetActor }).then((result) => {
                if (result && result.ok === false) {
                    log.debug('worldState flush failed', result.error);
                }
            }).catch((error) => {
                log.debug('worldState flush failed', error);
                showTopBarError('Could not save world state.');
            });
        }, this.flushMs);
        return true;
    }

    async flush({
        nodeType = nodeSettings.nodeType,
        storage = globalThis.localStorage,
        getActor = null,
    } = {}) {
        this.clearTimer();
        if (!this.dirty.size) return { ok: true, skipped: true, writes: 0 };
        const batch = [...this.dirty.values()];
        this.dirty.clear();
        if (isTreehouseHost(nodeType)) {
            this.saveLocal(storage);
            this.lastFlush = { backend: 'treehouse', count: batch.length };
            return { ok: true, backend: 'treehouse', writes: 1, entries: batch };
        }
        if (!isUserNode(nodeType)) {
            return { ok: true, skipped: true, writes: 0 };
        }
        const actorFactory = getActor || this.pendingGetActor || (async () => {
            const { getUserNodeActor } = await import('../nodes/nodeManager.js');
            return getUserNodeActor();
        });
        try {
            showTopBarProgress({ id: 'worldstate', label: 'Syncing world state…' });
            const payload = batch.map(worldStateToCanister).filter(Boolean);
            await withCanisterRetry(async () => {
                const actor = await actorFactory();
                if (!actor?.setWorldStateBatch) {
                    const missing = new Error('This node cannot store world state yet.');
                    missing.permanent = true;
                    throw missing;
                }
                return actor.setWorldStateBatch(payload);
            });
            this.nodeWrites += 1;
            this.flushRetryCount = 0;
            this.lastFlush = { backend: 'user_node', count: payload.length };
            clearTopBarProgress('worldstate');
            return { ok: true, backend: 'user_node', writes: 1, entries: batch };
        } catch (error) {
            // Keep dirty entries so a later flush can persist them; never drop silently.
            for (const entry of batch) this.dirty.set(entry.khetId, entry);
            const message = error?.message || 'Failed to save world state';
            clearTopBarProgress('worldstate');
            showTopBarError(`Could not save world state: ${message}`);
            const permanent = isPermanentError(error);
            if (!permanent && this.flushRetryCount < this.flushRetryLimit) {
                this.flushRetryCount += 1;
                this.scheduleFlush({ getActor: actorFactory });
            }
            return { ok: false, error: message, writes: 0, retrying: !permanent };
        }
    }

    async reset({
        nodeType = nodeSettings.nodeType,
        storage = globalThis.localStorage,
        getActor = null,
        canBuild = nodeSettings.canBuild,
    } = {}) {
        await this.flush({ nodeType, storage, getActor });
        this.replaceAll([]);
        this.dirty.clear();
        if (isTreehouseHost(nodeType)) {
            saveTreehouseWorldState([], storage);
            this.storageWrites += 1;
        } else if (isUserNode(nodeType) && (nodeType === 2 || canBuild)) {
            const actorFactory = getActor || (async () => {
                const { getUserNodeActor } = await import('../nodes/nodeManager.js');
                return getUserNodeActor();
            });
            const actor = await actorFactory();
            if (actor?.resetWorldState) {
                const result = await actor.resetWorldState();
                if (result && typeof result === 'object' && 'err' in result) {
                    return { ok: false, error: result.err };
                }
            }
        } else if (isUserNode(nodeType)) {
            return { ok: false, error: 'Only builders can reset world state.' };
        }
        await this.restoreLiveSceneDefaults();
        try {
            const { online } = await import('../network/peermesh.js');
            online?.send?.('worldstate', []);
            online?.send?.('interactionstate', []);
        } catch { /* peer sync is best-effort */ }
        return { ok: true, entries: [] };
    }

    dropKhet(khetId, {
        nodeType = nodeSettings.nodeType,
        storage = globalThis.localStorage,
    } = {}) {
        this.entries = dropWorldStateKhet(this.entries, khetId);
        this.dirty.delete(khetId);
        if (isTreehouseHost(nodeType)) saveTreehouseWorldState(this.snapshot(), storage);
        return this.snapshot();
    }
}

export const worldStateRuntime = new WorldStateRuntime();

/**
 * Load persistent worldState and apply it to the current scene.
 * @param {object} options Load options for the current node or TreeHouse.
 * @returns {Promise<Array>} Loaded worldState entries.
 * Side effect: Reads TreeHouse storage or user_node.getWorldState and mutates scene objects.
 */
export async function hydrateWorldStateForWorld(options = {}) {
    const loaded = await worldStateRuntime.load(options);
    await worldStateRuntime.applyToScene(loaded);
    return loaded;
}

/**
 * Flush dirty persistent worldState to TreeHouse storage or the user node.
 * @param {object} options Flush options, including getActor for user nodes.
 * @returns {Promise<*>}
 * Side effect: Writes localStorage or calls user_node.setWorldStateBatch.
 */
export async function flushWorldState(options = {}) {
    return worldStateRuntime.flush(options);
}

/**
 * Reset persistent worldState to authored defaults.
 * @param {object} options Reset options, including nodeType, canBuild, and getActor.
 * @returns {Promise<object>} Result with ok flag and optional error.
 * Side effect: Clears TreeHouse worldState or calls user_node.resetWorldState, then restores the scene.
 */
export async function resetPersistentWorldState(options = {}) {
    return worldStateRuntime.reset(options);
}

/**
 * Drop persistent world state khet.
 * @param {string} khetId
 * @param {object} options
 * @returns {void}
 */
export function dropPersistentWorldStateKhet(khetId, options = {}) {
    return worldStateRuntime.dropKhet(khetId, options);
}

/**
 * Snapshot persistent world state.
 * @returns {*}
 */
export function snapshotPersistentWorldState() {
    return worldStateRuntime.snapshot();
}

/**
 * Custom vars for khet.
 * @param {string} khetId
 * @returns {*}
 */
export function customVarsForKhet(khetId) {
    return worldStateRuntime.customVarsFor(khetId);
}
