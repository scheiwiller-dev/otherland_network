import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../runtime/sceneContext.js', () => ({
    sceneObjects: [],
    viewerState: { world: null, scene: null },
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
            'lamp-1': { khetId: 'lamp-1', label: 'Floor Lamp', khetType: 'SceneObject' },
            'door-1': { khetId: 'door-1', label: 'Front Door', khetType: 'SceneObject' },
            'crate-1': { khetId: 'crate-1', label: 'Crate', khetType: 'SceneObject' },
        },
    },
}));
vi.mock('../editor/outlinerPersist.js', () => ({
    currentOutlinerFolders: () => [],
}));
vi.mock('../runtime/worldLights.js', () => ({
    worldLightRuntime: {
        ensure() {},
        definitions: () => [{ lightId: 'lamp-1', khetId: 'lamp-1', enabled: true }],
        manager: { updateLight: vi.fn() },
    },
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

import { sceneObjects } from '../runtime/sceneContext.js';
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

function place(khetId) {
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({ emissive: 0x000000, emissiveIntensity: 0 }),
    );
    const root = new THREE.Group();
    root.userData.khetId = khetId;
    root.add(mesh);
    sceneObjects.push(root);
    return root;
}

describe('resetWorldState live scene restore', () => {
    beforeEach(() => {
        sceneObjects.length = 0;
        interactionEmitRuntime.reset();
        worldStateRuntime.resetMemory();
        worldLightRuntime.manager.updateLight.mockClear();
    });

    it('restores lamp, door, visibility, and linked lights immediately without a reload', async () => {
        const lamp = place('lamp-1');
        const door = place('door-1');
        const crate = place('crate-1');
        const storage = memoryStorage();

        await interactionEmitRuntime.executeEmit({
            event: 'toggle_emissive',
            targetKhetId: 'lamp-1',
            payload: { intensity: 2, color: '#ffd9a0', lightIds: ['lamp-1'], linkLight: true },
        }, { sourceKhetId: 'switch-1', persistState: true });
        await interactionEmitRuntime.executeEmit({
            event: 'toggle_light',
            targetKhetId: 'lamp-1',
            payload: { on: false, lightIds: ['lamp-1'] },
        }, { sourceKhetId: 'switch-1', persistState: true });
        await interactionEmitRuntime.executeEmit({
            event: 'toggle_door',
            targetKhetId: 'door-1',
        }, { sourceKhetId: 'switch-1', persistState: true });
        await interactionEmitRuntime.executeEmit({
            event: 'toggle_visible',
            targetKhetId: 'crate-1',
        }, { sourceKhetId: 'switch-1', persistState: true });

        expect(lamp.children[0].material.emissiveIntensity).toBe(2);
        expect(door.rotation.y).toBeCloseTo(Math.PI / 2);
        expect(crate.visible).toBe(false);
        expect(worldLightRuntime.manager.updateLight).toHaveBeenCalledWith('lamp-1', { enabled: false });

        const result = await worldStateRuntime.reset({ nodeType: 0, storage, canBuild: true });
        expect(result.ok).toBe(true);
        expect(worldStateRuntime.snapshot()).toEqual([]);
        expect(lamp.children[0].material.emissiveIntensity).toBe(0);
        expect(lamp.children[0].material.emissive.getHex()).toBe(0x000000);
        expect(door.rotation.y).toBeCloseTo(0);
        expect(crate.visible).toBe(true);
        expect(crate.userData.interactionHidden).toBe(false);
        expect(worldLightRuntime.manager.updateLight).toHaveBeenCalledWith('lamp-1', { enabled: true });
        expect(interactionEmitRuntime.snapshotStates()).toEqual([]);
    });
});
