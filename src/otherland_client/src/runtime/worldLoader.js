import { khetController } from '../khet/controller.js';
import { loadKhet } from '../khet/load.js';
import { createKhetProxyMesh, removeAndDisposeMesh } from './khetProxy.js';
import {
    LOAD_FULL,
    LOAD_LOD,
    WorldLodStreamer,
    playerLoadPosition,
} from './worldLod.js';
import { avatarState } from '../avatars/avatar.js';
import { online } from '../network/peermesh.js';
import { nodeSettings } from './nodeState.js';
import { createLogger } from '../utils/logger.js';
import { avatarSession } from '../avatars/session.js';
import { VIEWER_AVATAR_ID, isCustomAvatarSyncId, customIdFromSyncId } from '../avatars/policy.js';
import { resolveRememberedPick, buildJoinPickerOptions } from '../avatars/picker.js';
import { loadCustomAvatars } from '../avatars/customStore.js';
import { ensureCustomAvatarKhet } from '../avatars/customLoad.js';
import { applyViewerOnlyState, clearViewerOnlyState } from '../avatars/viewerOnly.js';
import { loadWorldAvatarConfig } from '../avatars/persist.js';
import { animationMixers, khetState, sceneObjects, viewerState } from './sceneContext.js';
import { applySkyDome, createOpenGround } from './environment.js';
import { boundingRadiusOf, worldStreaming } from './largeWorld.js';
import { portalRuntime } from './portals.js';
import { screenRuntime } from './screens.js';
import { worldLightRuntime } from './worldLights.js';
import { syncBehaviorsForWorld } from './behaviors.js';
import { syncInteractionsForWorld } from './interactions.js';
import { rebuildWorldBatches } from './instancing.js';
import { loadAtmosphereForNode } from './atmospherePersist.js';
import { applyEnvironmentSettings, hideEditGrid } from './environment.js';
import { peerSync } from './peerSync.js';
import { spatialAudio } from './spatialAudio.js';
import { replicantRuntime } from '../entities/replicantApi.js';
import {
    clearTopBarProgress,
    showTopBarError,
    showTopBarProgress,
} from '../ui/topBarStatus.js';

const log = createLogger('runtime/worldLoader');

function reportLodProgress({ phase, current, total }) {
    if (phase === 'nearby') {
        showTopBarProgress({
            id: 'world-sync',
            label: 'Loading nearby world…',
            current,
            total,
        });
        return;
    }
    if (phase === 'distant') {
        showTopBarProgress({
            id: 'world-lod',
            label: 'Showing distant landmarks…',
            current,
            total,
        });
        return;
    }
    if (phase === 'promote') {
        showTopBarProgress({
            id: 'world-promote',
            label: 'Streaming nearby assets…',
            current,
            total,
        });
    }
}

export const worldController = {
    loadedKhets: new Map(),
    fallbackGround: null,
    loadGeneration: 0,
    lodStreamer: null,
    lodUpdating: false,

    stale(generation) {
        if (generation === this.loadGeneration) return false;
        if (this.lodStreamer && !this.lodStreamer.aborted && generation === this.lodStreamer.generation) {
            return false;
        }
        return true;
    },

    nextSyncGeneration(generation) {
        const streamer = this.lodStreamer;
        const reused = generation == null
            || (generation === this.loadGeneration && streamer && streamer.generation === generation);
        if (reused) {
            this.loadGeneration += 1;
            if (this.lodStreamer) this.lodStreamer.generation = this.loadGeneration;
            return this.loadGeneration;
        }
        if (generation != null) return generation;
        return this.loadGeneration;
    },

    ensureLodStreamer() {
        if (this.lodStreamer) return this.lodStreamer;
        this.lodStreamer = new WorldLodStreamer({
            loadFull: (khetId, meta) => this.loadKhet(khetId, this.worldParams(), { ...meta, lod: false }),
            showDistant: (khetId, meta) => this.showDistantKhet(khetId, this.worldParams(), meta),
            unload: (khetId, meta) => this.unloadKhet(khetId, viewerState.scene, viewerState.world, meta),
            onProgress: reportLodProgress,
        });
        return this.lodStreamer;
    },

    worldParams() {
        return { sceneObjects, animationMixers, khetState, scene: viewerState.scene, world: viewerState.world };
    },

    async syncWithNode(params, generation = null) {
        generation = this.nextSyncGeneration(generation);
        try {
            log.debug(`Node Type is ${nodeSettings.nodeType}`);

            showTopBarProgress({ id: 'world-sync', label: 'Syncing world state…' });
            await khetController.loadAllKhets({ downloadBlobs: false });
            if (this.stale(generation)) {
                clearTopBarProgress('world-sync');
                return;
            }
            try {
                const { loadOutlinerStateForNode, applyLoadedSceneState } = await import('../editor/outlinerPersist.js');
                const loaded = await loadOutlinerStateForNode({
                    peerFolders: online.outlinerFolders || [],
                    peerSceneMeta: online.khetSceneMeta || [],
                    getActor: async () => {
                        const { getUserNodeActor } = await import('../nodes/nodeManager.js');
                        return getUserNodeActor();
                    },
                });
                applyLoadedSceneState(khetController.khets, loaded);
            } catch (error) {
                log.debug('Could not load outliner labels and folders:', error);
            }
            const nodeKhetIds = new Set(Object.keys(khetController.khets));
            log.debug(`Target node has ${nodeKhetIds.size} Khets`);

            const loadedKhetIds = new Set(this.loadedKhets.keys());
            log.debug(`Current node has ${loadedKhetIds.size} Khets`);

            const toUnload = [...loadedKhetIds].filter(id => !nodeKhetIds.has(id));
            log.debug('Khets to unload:', toUnload);
            for (const khetId of toUnload) {
                this.unloadKhet(khetId, params.scene, params.world);
            }

            const streamer = this.ensureLodStreamer();
            const playerPosition = playerLoadPosition(viewerState.camera || viewerState.playerRig);
            const snap = await streamer.begin({
                khets: khetController.khets,
                playerPosition,
                generation,
                forceFull: Boolean(viewerState.sceneEditorActive),
            });
            if (snap?.generation) {
                generation = snap.generation;
                this.loadGeneration = Math.max(this.loadGeneration, generation);
            }
            if (this.stale(generation)) {
                clearTopBarProgress('world-sync');
                clearTopBarProgress('world-lod');
                return;
            }

            log.debug(`Synced with node: unloaded ${toUnload.length} Khets`);
            clearTopBarProgress('world-sync');
            clearTopBarProgress('world-lod');
        } catch (error) {
            log.error('Error syncing with node:', error);
            clearTopBarProgress('world-sync');
            clearTopBarProgress('world-lod');
            showTopBarError('Could not sync this world.');
        }
    },

    async showDistantKhet(khetId, params, { level, generation = this.loadGeneration } = {}) {
        if (this.stale(generation)) return { mesh: null, body: null, isAvatar: false };
        if (this.loadedKhets.has(khetId)) return this.loadedKhets.get(khetId);
        if (level === LOAD_LOD) {
            const loaded = await this.loadKhet(khetId, params, { lod: true, generation });
            if (this.stale(generation)) return { mesh: null, body: null, isAvatar: false };
            if (loaded?.mesh) return loaded;
        }
        if (this.stale(generation)) return { mesh: null, body: null, isAvatar: false };
        const khet = khetController.getKhet(khetId);
        if (!khet) return { mesh: null, body: null, isAvatar: false };
        const mesh = createKhetProxyMesh(khet);
        params.scene?.add(mesh);
        params.sceneObjects?.push(mesh);
        this.loadedKhets.set(khetId, { mesh, body: null, isAvatar: false, level: 'proxy' });
        worldStreaming.register(mesh, { radius: boundingRadiusOf(mesh) });
        return { mesh, body: null, isAvatar: false };
    },

    async loadKhet(khetId, params, { lod = false, generation = this.loadGeneration } = {}) {
        const targetLevel = lod ? LOAD_LOD : LOAD_FULL;
        const existing = this.loadedKhets.get(khetId);
        if (existing && existing.level === targetLevel && existing.mesh) {
            log.debug(`Khet ${khetId} already loaded`);
            return existing;
        }
        const { mesh, body, isAvatar } = await loadKhet(khetId, params, {
            lod,
            signal: khetController.downloadSignal(),
        });
        if (this.stale(generation)) {
            if (mesh) removeAndDisposeMesh(mesh, params.scene);
            if (body && params.world) params.world.removeRigidBody(body);
            return { mesh: null, body: null, isAvatar };
        }
        if (!mesh) {
            return existing || { mesh: null, body: null, isAvatar };
        }
        if (existing) this.unloadKhet(khetId, params.scene, params.world, { keepCatalogue: true });
        this.loadedKhets.set(khetId, { mesh, body, isAvatar, level: targetLevel });
        if (mesh && !isAvatar) {
            worldStreaming.register(mesh, { radius: boundingRadiusOf(mesh) });
        }
        return { mesh, body, isAvatar };
    },

    unloadKhet(khetId, scene, world) {
        const khet = this.loadedKhets.get(khetId);
        if (khet) {
            if (khet.mesh) {
                worldStreaming.unregister(khet.mesh);
                const index = sceneObjects.indexOf(khet.mesh);
                if (index !== -1) sceneObjects.splice(index, 1);
                removeAndDisposeMesh(khet.mesh, scene);
                khet.mesh.userData.body = null;
            }
            if (khet.body) world.removeRigidBody(khet.body);
            this.loadedKhets.delete(khetId);
            if (this.currentAvatarId === khetId) {
                this.currentAvatarId = null;
            }
            if (khet.isAvatar) {
                avatarState.setAvatarBody(null);
                avatarState.setAvatarMesh(null);
                avatarState.setSelectedAvatarId(null);
            }
        }
    },

    clearAllKhets(scene, world) {
        this.loadGeneration += 1;
        this.lodStreamer?.abort();
        khetController.abortDownloads();
        clearTopBarProgress('world-sync');
        clearTopBarProgress('world-lod');
        clearTopBarProgress('world-promote');
        for (const khet of this.loadedKhets.values()) {
            if (khet.mesh) {
                const index = sceneObjects.indexOf(khet.mesh);
                if (index !== -1) sceneObjects.splice(index, 1);
                removeAndDisposeMesh(khet.mesh, scene);
                khet.mesh.userData.body = null;
            }
            if (khet.body) world.removeRigidBody(khet.body);
        }
        this.loadedKhets.clear();
        worldStreaming.clear();
        avatarState.setAvatarBody(null);
        avatarState.setAvatarMesh(null);
        avatarState.setSelectedAvatarId(null);
        this.unloadFallbackGround(scene, world);
        portalRuntime.manager?.clear({ persist: false });
        screenRuntime.manager?.clear();
        worldLightRuntime.manager?.clear();
        spatialAudio.detachAll();
        peerSync.unbind();
        replicantRuntime.clear();
    },

    unloadFallbackGround(scene = viewerState.scene, world = viewerState.world) {
        if (this.fallbackGround) {
            const { mesh, body } = this.fallbackGround;
            if (mesh) {
                scene.remove(mesh);
                if (mesh.userData) {
                    mesh.userData.body = null;
                }
            }
            if (body) {
                world.removeRigidBody(body);
            }
            const index = sceneObjects.indexOf(mesh);
            if (index !== -1) {
                sceneObjects.splice(index, 1);
            }
            this.fallbackGround = null;
            log.debug('Unloaded fallback ground plane');
        }
    },

    async loadScene(params, nodeSettings) {
        const generation = ++this.loadGeneration;
        params.sceneObjects.length = 0;
        params.animationMixers.length = 0;
        params.khetState.executors.length = 0;

        this.unloadFallbackGround(params.scene, params.world);
        applySkyDome(params.scene);

            await worldController.syncWithNode(params, generation);
            if (this.stale(this.loadGeneration)) return;
            for (const loaded of this.loadedKhets.values()) {
                if (loaded?.mesh && !loaded.isAvatar && !params.sceneObjects.includes(loaded.mesh)) {
                    params.sceneObjects.push(loaded.mesh);
                }
            }

        if (!Object.values(khetController.khets).some(khet => khet.khetType === 'SceneObject') && nodeSettings.groundPlane) {
            await this.loadFallbackGround(nodeSettings);
        }

        const worldConfig = await loadWorldAvatarConfig({
            nodeType: nodeSettings.nodeType,
            peerConfig: online.nodeConfig || online.avatarConfig || null,
            getActor: async () => {
                const { getUserNodeActor } = await import('../nodes/nodeManager.js');
                return getUserNodeActor();
            },
        });
        avatarSession.setWorldConfig(worldConfig);

        await this.loadAvatarObject(params);

        await online.loadRemoteAvatars();
        await portalRuntime.syncWorld();
        await screenRuntime.syncWorld();
        await worldLightRuntime.syncWorld();
        await syncBehaviorsForWorld();
        await syncInteractionsForWorld();
        const atmosphere = await loadAtmosphereForNode({
            nodeType: nodeSettings.nodeType,
            peerAtmosphere: online.atmosphere || null,
            getActor: async () => {
                const { getUserNodeActor } = await import('../nodes/nodeManager.js');
                return getUserNodeActor();
            },
        });
        applyEnvironmentSettings(atmosphere);
        if (!viewerState.sceneEditorActive) hideEditGrid(params.scene);
        rebuildWorldBatches(
            [...this.loadedKhets.values()].filter((item) => item?.mesh && !item.isAvatar).map((item) => item.mesh),
            params.scene,
        );
        peerSync.onWorldReload();
    },

    async setAvatar(newAvatarId, params) {
        const currentAvatarId = avatarState.getSelectedAvatarId();

        if (currentAvatarId && currentAvatarId !== newAvatarId) {
            await this.unloadKhet(currentAvatarId, viewerState.scene, viewerState.world);
        }
        const { mesh, body, isAvatar } = await this.loadKhet(newAvatarId, params, { lod: false });
        if (isAvatar && mesh) {
            clearViewerOnlyState(avatarState);
            avatarState.setSelectedAvatarId(newAvatarId);
            avatarState.setAvatarBody(body);
            avatarState.setAvatarMesh(mesh);
            viewerState.cameraController.setTarget(mesh);
        } else {
            log.warn(`Khet ${newAvatarId} is not an avatar`);
        }
    },

    async applyJoinPick(params) {
        const pick = avatarSession.pick;
        if (!pick || pick.kind === 'viewer' || pick.id === VIEWER_AVATAR_ID) {
            applyViewerOnlyState(avatarState);
            if (online.connected) online.send('avatar', VIEWER_AVATAR_ID);
            return;
        }
        if (pick.kind === 'custom') {
            const custom = loadCustomAvatars().avatars.find((item) => item.id === pick.id);
            const prepared = custom ? await ensureCustomAvatarKhet(custom) : { ok: false };
            if (!prepared.ok) {
                applyViewerOnlyState(avatarState);
                return;
            }
            await worldController.setAvatar(prepared.khetId, params);
            if (online.connected) online.send('avatar', prepared.khetId);
            return;
        }
        const standard = avatarSession.standardAvatars.find((item) => item.id === pick.id || item.khetId === pick.id);
        const khetId = standard?.khetId || pick.id;
        await worldController.setAvatar(khetId, params);
        if (online.connected) online.send('avatar', khetId);
    },

    async loadAvatarObject(params) {
        if (!avatarSession.pick) {
            const built = buildJoinPickerOptions({
                policy: avatarSession.policy,
                standardAvatars: avatarSession.standardAvatars,
                customState: loadCustomAvatars(),
                worldKhets: khetController.khets,
            });
            avatarSession.setPick(resolveRememberedPick(null, built.options, loadCustomAvatars()));
        }
        const selected = avatarState.getSelectedAvatarId();
        if (!avatarSession.pick && selected && selected !== VIEWER_AVATAR_ID) {
            if (isCustomAvatarSyncId(selected)) {
                avatarSession.setPick({ kind: 'custom', id: customIdFromSyncId(selected) });
            } else {
                avatarSession.setPick({ kind: 'standard', id: selected });
            }
        }
        log.debug('Avatar pick: ' + JSON.stringify(avatarSession.pick));
        await this.applyJoinPick(params);
    },

    async loadFallbackGround(nodeSettings) {
        const size = nodeSettings.groundPlaneSize || 100;
        const color = nodeSettings.groundPlaneColor || 0x6f8f62;
        const { mesh, body } = createOpenGround({ size, color, world: viewerState.world });
        viewerState.scene.add(mesh);
        sceneObjects.push(mesh);
        this.fallbackGround = { mesh, body };
        log.debug('Loaded open fallback ground plane');
    },

    updateLodFromViewer(cameraPosition) {
        if (!this.lodStreamer || this.lodStreamer.aborted || !this.lodStreamer.largeWorld) return;
        if (this.lodUpdating) return;
        const generation = this.lodStreamer.generation;
        const forceFull = Boolean(viewerState.sceneEditorActive);
        this.lodUpdating = true;
        this.lodStreamer.update(playerLoadPosition(cameraPosition), { generation, forceFull })
            .catch((error) => log.debug('LOD promotion skipped:', error))
            .finally(() => {
                this.lodUpdating = false;
                clearTopBarProgress('world-promote');
            });
    },
};

export { animationMixers, khetState, sceneObjects };
