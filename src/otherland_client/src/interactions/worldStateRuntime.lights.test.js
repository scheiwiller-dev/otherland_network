import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../runtime/sceneContext.js', () => ({
    sceneObjects: [],
    viewerState: { world: null, scene: null, camera: null },
}));
vi.mock('../runtime/nodeState.js', () => ({
    nodeSettings: { nodeType: 0, canInteract: true, canBuild: true },
}));
vi.mock('../network/peermesh.js', () => ({
    online: { send: vi.fn() },
}));
vi.mock('../khet/controller.js', () => ({
    khetController: {
        khets: {
            'switch-1': { khetId: 'switch-1', label: 'Wall Switch', khetType: 'InteractiveObject' },
        },
    },
}));
vi.mock('../editor/outlinerPersist.js', () => ({
    currentOutlinerFolders: () => [],
}));
vi.mock('../runtime/behaviors.js', () => ({
    behaviorRuntime: {
        behaviors: new Map(),
        states: new Map(),
        applyVisual: vi.fn(),
        resetToAuthoredDefaults: vi.fn(),
        applyStates: vi.fn(),
    },
}));
vi.mock('../nodes/nodeManager.js', () => ({ getUserNodeActor: vi.fn() }));

import { sceneObjects, viewerState } from '../runtime/sceneContext.js';
import { worldLightRuntime } from '../runtime/worldLights.js';
import { interactionEmitRuntime } from './emitRuntime.js';
import { worldStateRuntime } from './worldStateRuntime.js';

function memoryStorage(initial = {}) {
    const data = { ...initial };
    return {
        data,
        getItem: (key) => (key in data ? data[key] : null),
        setItem: (key, value) => { data[key] = String(value); },
    };
}

function placeSwitch() {
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.3, 0.08),
        new THREE.MeshStandardMaterial(),
    );
    const root = new THREE.Group();
    root.userData.khetId = 'switch-1';
    root.add(mesh);
    sceneObjects.push(root);
    return root;
}

describe('resetWorldState restores switched-off linked lights', () => {
    beforeEach(() => {
        sceneObjects.length = 0;
        viewerState.scene = new THREE.Scene();
        viewerState.camera = null;
        interactionEmitRuntime.reset();
        worldStateRuntime.resetMemory();
        worldLightRuntime.ensure();
        worldLightRuntime.manager.clear({ scene: viewerState.scene });
    });

    it('turns a wall-switch lightIds target back on immediately after resetWorldState', async () => {
        placeSwitch();
        const placed = worldLightRuntime.manager.addLight({
            lightId: 'ceiling-1',
            fixture: 'warm-lamp',
            intensity: 1.4,
            position: [0, 2.4, 0],
        }, { scene: viewerState.scene });
        const entry = worldLightRuntime.manager.getLight('ceiling-1');
        const light = entry.light;
        expect(placed.lightId).toBe('ceiling-1');
        expect(light.isLight).toBe(true);
        expect(light.visible).toBe(true);
        expect(light.intensity).toBe(1.4);

        await interactionEmitRuntime.executeEmit({
            event: 'toggle_light',
            targetKhetId: 'switch-1',
            payload: { on: false, lightIds: ['ceiling-1'] },
        }, { sourceKhetId: 'switch-1', persistState: true });

        expect(light.visible).toBe(false);

        const result = await worldStateRuntime.reset({
            nodeType: 0,
            storage: memoryStorage(),
            canBuild: true,
        });
        expect(result.ok).toBe(true);
        expect(light.visible).toBe(true);
        expect(light.intensity).toBe(1.4);
    });
});
