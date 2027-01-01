import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

const send = vi.fn();

vi.mock('../runtime/sceneContext.js', () => ({
    sceneObjects: [],
    viewerState: { world: null, scene: null },
}));
vi.mock('../runtime/nodeState.js', () => ({
    nodeSettings: { canInteract: true },
}));
vi.mock('../network/peermesh.js', () => ({
    online: { send },
}));
vi.mock('../khet/controller.js', () => ({
    khetController: {
        khets: {
            'lamp-1': { khetId: 'lamp-1', label: 'Floor Lamp', khetType: 'SceneObject' },
            'door-1': { khetId: 'door-1', label: 'Front Door', khetType: 'SceneObject' },
        },
    },
}));
vi.mock('../editor/outlinerPersist.js', () => ({
    currentOutlinerFolders: () => [],
}));
vi.mock('../runtime/worldLights.js', () => ({
    worldLightRuntime: {
        ensure() {},
        definitions: () => [],
        manager: { updateLight: vi.fn() },
    },
}));
vi.mock('../runtime/behaviors.js', () => ({
    behaviorRuntime: {
        behaviors: new Map(),
        states: new Map(),
        applyVisual: vi.fn(),
    },
}));

import { sceneObjects } from '../runtime/sceneContext.js';
import { nodeSettings } from '../runtime/nodeState.js';
import { interactionEventBus } from './eventBus.js';
import { interactionEmitRuntime } from './emitRuntime.js';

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

describe('object-to-object emit runtime and PeerJS sync', () => {
    beforeEach(() => {
        sceneObjects.length = 0;
        nodeSettings.canInteract = true;
        send.mockClear();
        interactionEmitRuntime.reset();
        interactionEventBus.reset();
        interactionEmitRuntime.broadcast = true;
    });

    it('runs toggle_emissive, custom bus events, and broadcasts once', async () => {
        const lamp = place('lamp-1');
        const heard = vi.fn();
        interactionEventBus.onEvent('lamp-1', heard);
        const result = await interactionEmitRuntime.executeEmit({
            event: 'toggle_emissive',
            targetKhetId: 'lamp-1',
            payload: { intensity: 1.5, color: '#ffd9a0' },
        }, { sourceKhetId: 'switch-1' });
        expect(result.ok).toBe(true);
        expect(lamp.children[0].material.emissiveIntensity).toBe(1.5);
        expect(heard).toHaveBeenCalled();
        expect(send).toHaveBeenCalledWith('interactionemit', expect.objectContaining({
            event: 'toggle_emissive',
            targetKhetId: 'lamp-1',
        }));

        const custom = vi.fn();
        interactionEventBus.onEvent('lamp-1', custom);
        await interactionEmitRuntime.executeEmit({
            event: 'party_mode',
            targetKhetId: 'lamp-1',
            payload: { hue: 12 },
        }, { sourceKhetId: 'switch-1' });
        expect(custom).toHaveBeenCalledWith(expect.objectContaining({ event: 'party_mode' }));
    });

    it('applies remote emits without echoing back onto PeerJS', async () => {
        place('lamp-1');
        await interactionEmitRuntime.applyRemoteEmit({
            sourceKhetId: 'switch-1',
            targetKhetId: 'lamp-1',
            event: 'toggle_emissive',
            payload: { on: true, intensity: 2, color: '#ffffff' },
            eventId: 'ie-remote',
        });
        expect(interactionEmitRuntime.stateFor('lamp-1').luminosityOn).toBe(true);
        expect(send).not.toHaveBeenCalled();
        await interactionEmitRuntime.applyRemoteEmit({
            sourceKhetId: 'switch-1',
            targetKhetId: 'lamp-1',
            event: 'toggle_emissive',
            payload: { on: true, intensity: 2, color: '#ffffff' },
            eventId: 'ie-remote',
        });
        expect(send).not.toHaveBeenCalled();
    });

    it('blocks guests without canInteract from triggering or broadcasting emit events', async () => {
        place('lamp-1');
        nodeSettings.canInteract = false;
        const result = await interactionEmitRuntime.executeEmit({
            event: 'toggle_visible',
            targetKhetId: 'lamp-1',
        }, { sourceKhetId: 'switch-1' });
        expect(result).toMatchObject({ ok: false, reason: 'canInteract' });
        expect(send).not.toHaveBeenCalled();
        expect(sceneObjects[0].visible).toBe(true);
    });

    it('toggles door and visibility through built-in events', async () => {
        const door = place('door-1');
        await interactionEmitRuntime.executeEmit({
            event: 'toggle_door',
            targetKhetId: 'door-1',
        }, { sourceKhetId: 'switch-1' });
        expect(interactionEmitRuntime.stateFor('door-1').doorOpen).toBe(true);
        expect(door.rotation.y).toBeCloseTo(Math.PI / 2);

        const lamp = place('lamp-1');
        await interactionEmitRuntime.executeEmit({
            event: 'toggle_visible',
            targetKhetId: 'lamp-1',
        }, { sourceKhetId: 'switch-1' });
        expect(lamp.visible).toBe(false);
        expect(interactionEmitRuntime.snapshotStates().some((item) => item.khetId === 'lamp-1' && item.visible === false)).toBe(true);
    });
});
