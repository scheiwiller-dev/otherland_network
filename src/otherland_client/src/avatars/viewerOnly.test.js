import { beforeEach, describe, expect, it, vi } from 'vitest';

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }));
vi.mock('../utils/logger.js', () => ({
    createLogger: () => ({
        debug: vi.fn(),
        info: vi.fn(),
        warn,
        error: vi.fn(),
    }),
}));

vi.mock('../khet/controller.js', () => ({
    khetController: {
        khets: {},
        getAvatars: () => [],
        loadAllKhets: vi.fn(async () => []),
    },
}));
vi.mock('../khet/load.js', () => ({ loadKhet: vi.fn() }));
vi.mock('../network/peermesh.js', () => ({ online: { connected: false, loadRemoteAvatars: vi.fn(), send: vi.fn() } }));
vi.mock('../runtime/nodeState.js', () => ({ nodeSettings: { nodeType: 0, groundPlane: false } }));
vi.mock('../runtime/sceneContext.js', () => ({
    animationMixers: [],
    khetState: { executors: [] },
    sceneObjects: [],
    viewerState: { scene: { add() {}, remove() {} }, world: {}, sceneEditorActive: false, cameraController: { setTarget: vi.fn() } },
}));
vi.mock('../runtime/environment.js', () => ({
    applySkyDome: vi.fn(),
    createOpenGround: vi.fn(),
    applyEnvironmentSettings: vi.fn(),
    hideEditGrid: vi.fn(),
}));
vi.mock('../runtime/largeWorld.js', () => ({
    boundingRadiusOf: () => 1,
    worldStreaming: { register() {}, unregister() {}, clear() {}, forceVisible: false, update() {} },
}));
vi.mock('../runtime/portals.js', () => ({ portalRuntime: { manager: { clear() {} }, syncWorld: vi.fn() } }));
vi.mock('../runtime/screens.js', () => ({ screenRuntime: { manager: { clear() {} }, syncWorld: vi.fn() } }));
vi.mock('../runtime/worldLights.js', () => ({ worldLightRuntime: { manager: { clear() {} }, syncWorld: vi.fn() } }));
vi.mock('../runtime/behaviors.js', () => ({ syncBehaviorsForWorld: vi.fn() }));
vi.mock('../runtime/interactions.js', () => ({ syncInteractionsForWorld: vi.fn() }));
vi.mock('../runtime/instancing.js', () => ({ rebuildWorldBatches: vi.fn() }));
vi.mock('../runtime/atmospherePersist.js', () => ({ loadAtmosphereForNode: vi.fn(async () => ({})) }));
vi.mock('../runtime/peerSync.js', () => ({ peerSync: { unbind() {}, onWorldReload() {} } }));
vi.mock('../runtime/spatialAudio.js', () => ({ spatialAudio: { detachAll() {} } }));
vi.mock('../entities/replicantApi.js', () => ({ replicantRuntime: { clear() {} } }));

import { avatarState } from './avatar.js';
import { avatarSession } from './session.js';
import { worldController } from '../runtime/worldLoader.js';
import { NO_AVATARS_WARNING, applyViewerOnlyState, isViewerOnlyActive } from './viewerOnly.js';

describe('viewer-only load path', () => {
    beforeEach(() => {
        warn.mockClear();
        avatarState.setAvatarBody(null);
        avatarState.setAvatarMesh(null);
        avatarState.setSelectedAvatarId(null);
        avatarState.viewerOnly = false;
        avatarSession.setPick({ kind: 'viewer', id: 'viewer' });
        avatarSession.setWorldConfig({ policy: { mode: 'allow_custom', allowViewerOnly: true }, standardAvatars: [] });
    });

    it('enters with no avatar mesh and never warns about missing avatars', async () => {
        await worldController.loadAvatarObject({
            scene: {},
            sceneObjects: [],
            world: {},
            animationMixers: [],
            khetState: {},
        });
        expect(avatarState.getAvatarMesh()).toBeNull();
        expect(avatarState.avatarBody).toBeNull();
        expect(isViewerOnlyActive(avatarState)).toBe(true);
        expect(warn.mock.calls.flat().join(' ')).not.toContain(NO_AVATARS_WARNING);
    });

    it('falls back to viewer-only when a world has no avatars and no pick yet', async () => {
        avatarSession.clearPick();
        await worldController.loadAvatarObject({
            scene: {},
            sceneObjects: [],
            world: {},
            animationMixers: [],
            khetState: {},
        });
        expect(isViewerOnlyActive(avatarState)).toBe(true);
        expect(warn.mock.calls.flat().join(' ')).not.toContain(NO_AVATARS_WARNING);
    });

    it('clears any previous mesh when switching to viewer-only', () => {
        avatarState.setAvatarMesh({ parent: { remove() {} } });
        applyViewerOnlyState(avatarState);
        expect(avatarState.getAvatarMesh()).toBeNull();
        expect(avatarState.selectedAvatarId).toBe('viewer');
    });
});
