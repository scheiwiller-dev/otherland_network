import { beforeEach, describe, expect, it, vi } from 'vitest';

const loadKhet = vi.fn();
const getKhet = vi.fn();

vi.mock('../khet/controller.js', () => ({
    khetController: {
        khets: {},
        getKhet: (...args) => getKhet(...args),
        downloadSignal: () => null,
        abortDownloads: vi.fn(),
        loadAllKhets: vi.fn(async () => []),
    },
}));
vi.mock('../khet/load.js', () => ({
    loadKhet: (...args) => loadKhet(...args),
}));
vi.mock('../avatars/avatar.js', () => ({
    avatarState: {
        setAvatarBody: vi.fn(),
        setAvatarMesh: vi.fn(),
        setSelectedAvatarId: vi.fn(),
        getSelectedAvatarId: vi.fn(() => null),
    },
}));
vi.mock('../network/peermesh.js', () => ({
    online: { khetsAreLoaded: true, khets: {}, loadRemoteAvatars: vi.fn(async () => {}) },
}));
vi.mock('./nodeState.js', () => ({
    nodeSettings: { nodeType: 2, groundPlane: false },
}));
vi.mock('../avatars/session.js', () => ({
    avatarSession: { pick: { kind: 'viewer', id: 'viewer' }, setWorldConfig: vi.fn() },
}));
vi.mock('./sceneContext.js', () => ({
    animationMixers: [],
    khetState: { executors: [] },
    sceneObjects: [],
    viewerState: {
        scene: { add: vi.fn(), remove: vi.fn() },
        world: { removeRigidBody: vi.fn() },
        sceneEditorActive: false,
        camera: { position: { x: 0, y: 0, z: 0 } },
        playerRig: null,
    },
}));
vi.mock('./environment.js', () => ({
    applySkyDome: vi.fn(),
    createOpenGround: vi.fn(),
    applyEnvironmentSettings: vi.fn(),
    hideEditGrid: vi.fn(),
}));
vi.mock('./largeWorld.js', () => ({
    boundingRadiusOf: () => 1,
    worldStreaming: { register: vi.fn(), unregister: vi.fn(), clear: vi.fn() },
}));
vi.mock('./portals.js', () => ({ portalRuntime: { manager: { clear: vi.fn() }, syncWorld: vi.fn() } }));
vi.mock('./screens.js', () => ({ screenRuntime: { manager: { clear: vi.fn() }, syncWorld: vi.fn() } }));
vi.mock('./worldLights.js', () => ({ worldLightRuntime: { manager: { clear: vi.fn() }, syncWorld: vi.fn() } }));
vi.mock('./behaviors.js', () => ({ syncBehaviorsForWorld: vi.fn() }));
vi.mock('./interactions.js', () => ({ syncInteractionsForWorld: vi.fn() }));
vi.mock('./instancing.js', () => ({ rebuildWorldBatches: vi.fn() }));
vi.mock('./atmospherePersist.js', () => ({ loadAtmosphereForNode: vi.fn(async () => null) }));
vi.mock('./peerSync.js', () => ({ peerSync: { unbind: vi.fn(), onWorldReload: vi.fn() } }));
vi.mock('./spatialAudio.js', () => ({ spatialAudio: { detachAll: vi.fn() } }));
vi.mock('../entities/replicantApi.js', () => ({ replicantRuntime: { clear: vi.fn() } }));
vi.mock('../ui/topBarStatus.js', () => ({
    clearTopBarProgress: vi.fn(),
    showTopBarError: vi.fn(),
    showTopBarProgress: vi.fn(),
}));
vi.mock('../avatars/policy.js', () => ({
    VIEWER_AVATAR_ID: 'viewer',
    isCustomAvatarSyncId: () => false,
    customIdFromSyncId: (id) => id,
}));
vi.mock('../avatars/picker.js', () => ({
    resolveRememberedPick: vi.fn(),
    buildJoinPickerOptions: vi.fn(() => ({ options: [] })),
}));
vi.mock('../avatars/customStore.js', () => ({ loadCustomAvatars: () => ({ avatars: [] }) }));
vi.mock('../avatars/customLoad.js', () => ({ ensureCustomAvatarKhet: vi.fn() }));
vi.mock('../avatars/viewerOnly.js', () => ({
    applyViewerOnlyState: vi.fn(),
    clearViewerOnlyState: vi.fn(),
}));
vi.mock('../avatars/persist.js', () => ({ loadWorldAvatarConfig: vi.fn(async () => ({})) }));

import { worldController } from './worldLoader.js';
import { LOAD_LOD, LOAD_PROXY } from './worldLod.js';
import { viewerState, sceneObjects } from './sceneContext.js';

describe('world loader LOD edge cases', () => {
    beforeEach(() => {
        loadKhet.mockReset();
        getKhet.mockReset();
        worldController.loadedKhets = new Map();
        worldController.loadGeneration = 1;
        worldController.lodStreamer = null;
        sceneObjects.length = 0;
        viewerState.scene.add.mockClear();
    });

    it('does not recreate a proxy after a stale distant LOD load', async () => {
        getKhet.mockReturnValue({
            khetId: 'tower',
            khetType: 'SceneObject',
            position: [180, 0, 0],
            originalSize: [1, 1, 1],
            scale: [1, 1, 1],
        });
        loadKhet.mockImplementation(async () => {
            worldController.loadGeneration = 2;
            return { mesh: null, body: null, isAvatar: false };
        });
        const result = await worldController.showDistantKhet('tower', {
            scene: viewerState.scene,
            sceneObjects,
            world: viewerState.world,
        }, { level: LOAD_LOD, generation: 1 });
        expect(result.mesh).toBeNull();
        expect(worldController.loadedKhets.has('tower')).toBe(false);
        expect(viewerState.scene.add).not.toHaveBeenCalled();
    });

    it('keeps a distant proxy when full-resolution promotion fails', async () => {
        const proxy = { name: 'proxy', userData: {}, parent: null };
        worldController.loadedKhets.set('tower', {
            mesh: proxy,
            body: null,
            isAvatar: false,
            level: LOAD_PROXY,
        });
        loadKhet.mockResolvedValue({ mesh: null, body: null, isAvatar: false });
        const result = await worldController.loadKhet('tower', {
            scene: viewerState.scene,
            sceneObjects,
            world: viewerState.world,
        }, { lod: false, generation: 1 });
        expect(result.mesh).toBe(proxy);
        expect(worldController.loadedKhets.get('tower').mesh).toBe(proxy);
        expect(worldController.loadedKhets.get('tower').level).toBe(LOAD_PROXY);
    });

    it('bumps load generation when an editor refresh reuses the live LOD generation', () => {
        worldController.loadGeneration = 4;
        worldController.lodStreamer = { generation: 4, aborted: false };
        expect(worldController.nextSyncGeneration(null)).toBe(5);
        expect(worldController.loadGeneration).toBe(5);
        expect(worldController.lodStreamer.generation).toBe(5);
        expect(worldController.stale(4)).toBe(true);
    });
});
