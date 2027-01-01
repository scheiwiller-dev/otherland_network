import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('./sceneContext.js', () => ({
    sceneObjects: [],
    viewerState: { sceneEditorActive: false, camera: null, canvas: null, scene: { add() {} }, playerRig: null },
}));
vi.mock('../avatars/avatar.js', () => ({
    avatarState: { avatarMesh: { position: { x: 0, y: 0, z: 0 } } },
}));
vi.mock('./nodeState.js', () => ({
    nodeSettings: { canInteract: true, nodeType: 0, canBuild: true },
}));
vi.mock('./behaviors.js', () => ({
    behaviorRuntime: {
        replaceAll: vi.fn(),
        setBehavior: vi.fn(),
        trigger: vi.fn(async () => true),
    },
}));
vi.mock('../ui/actionHints.js', () => ({ showActionToast: vi.fn() }));
vi.mock('../interactions/emitRuntime.js', () => ({
    interactionEmitRuntime: {
        executeEmit: vi.fn(async () => ({ ok: true })),
        reset: vi.fn(),
        applyStates: vi.fn(),
    },
}));

import { avatarState } from '../avatars/avatar.js';
import { nodeSettings } from './nodeState.js';
import { sceneObjects, viewerState } from './sceneContext.js';
import { behaviorRuntime } from './behaviors.js';
import { hintForActiveInteraction, interactionRuntime } from './interactions.js';
import { interactionEmitRuntime } from '../interactions/emitRuntime.js';

function meshAt(khetId, x = 0, y = 0, z = 0) {
    return {
        userData: { khetId },
        position: { x, y, z },
        updateMatrixWorld() {},
        localToWorld(vec) {
            return { x: x + vec.x, y: y + vec.y, z: z + vec.z };
        },
        add() {},
    };
}

describe('interaction runtime triggering and HUD gating', () => {
    beforeEach(() => {
        sceneObjects.length = 0;
        nodeSettings.canInteract = true;
        viewerState.sceneEditorActive = false;
        avatarState.avatarMesh = { position: { x: 0, y: 0, z: 0 } };
        viewerState.playerRig = null;
        interactionRuntime.replaceAll([]);
        interactionRuntime.inside.clear();
        behaviorRuntime.trigger.mockClear();
        behaviorRuntime.setBehavior.mockClear();
        interactionEmitRuntime.executeEmit.mockClear();
    });

    it('builds the E hint from the point label and gates guests', () => {
        sceneObjects.push(meshAt('door-1', 0, 0, 0));
        interactionRuntime.replaceAll([{
            id: 'ip-door',
            khetId: 'door-1',
            label: 'Open door',
            localOffset: [0, 0, 0],
            range: 2,
            trigger: 'use',
            action: { kind: 'behavior', behaviorType: 'door' },
        }]);
        expect(hintForActiveInteraction().text).toBe('[E] Open door');
        nodeSettings.canInteract = false;
        expect(hintForActiveInteraction().text).toMatch(/Guests can look around/);
        interactionRuntime.replaceAll([{
            id: 'ip-sign',
            khetId: 'door-1',
            label: 'Read sign',
            localOffset: [0, 0, 0],
            range: 2,
            trigger: 'use',
            action: { kind: 'behavior', behaviorType: 'info_sign', title: 'Hi', text: 'Welcome' },
        }]);
        expect(hintForActiveInteraction().text).toBe('[E] Read sign');
    });

    it('triggers use actions and no-ops reserved script handlers', async () => {
        sceneObjects.push(meshAt('door-1'));
        interactionRuntime.replaceAll([{
            id: 'ip-door',
            khetId: 'door-1',
            label: 'Open door',
            localOffset: [0, 0, 0],
            range: 2,
            action: { kind: 'behavior', behaviorType: 'door' },
        }]);
        expect(await interactionRuntime.trigger('ip-door', { source: 'key' })).toBe(true);
        expect(behaviorRuntime.trigger).toHaveBeenCalled();

        interactionRuntime.replaceAll([{
            id: 'ip-script',
            khetId: 'door-1',
            label: 'Run script',
            localOffset: [0, 0, 0],
            range: 2,
            action: { kind: 'script', handler: 'wave' },
        }]);
        expect(await interactionRuntime.trigger('ip-script')).toBe(true);
    });

    it('routes emit actions through the object-to-object runtime and gates guests', async () => {
        sceneObjects.push(meshAt('switch-1'));
        interactionRuntime.replaceAll([{
            id: 'ip-emit',
            khetId: 'switch-1',
            label: 'Toggle lamp',
            localOffset: [0, 0, 0],
            range: 2,
            action: { kind: 'emit', event: 'toggle_emissive', targetKhetId: 'lamp-1' },
        }]);
        expect(await interactionRuntime.trigger('ip-emit')).toBe(true);
        expect(interactionEmitRuntime.executeEmit).toHaveBeenCalled();
        nodeSettings.canInteract = false;
        interactionEmitRuntime.executeEmit.mockClear();
        expect(await interactionRuntime.trigger('ip-emit')).toBe(false);
        expect(interactionEmitRuntime.executeEmit).not.toHaveBeenCalled();
    });

    it('fires proximity enter and exit once per crossing', async () => {
        sceneObjects.push(meshAt('pad-1'));
        interactionRuntime.replaceAll([{
            id: 'ip-enter',
            khetId: 'pad-1',
            label: 'Arrive',
            localOffset: [0, 0, 0],
            range: 2,
            trigger: 'proximity_enter',
            action: { kind: 'behavior', behaviorType: 'info_sign', title: 'Hi', text: 'Hello' },
        }, {
            id: 'ip-exit',
            khetId: 'pad-1',
            label: 'Leave',
            localOffset: [0, 0, 0],
            range: 2,
            trigger: 'proximity_exit',
            action: { kind: 'emit', event: 'left' },
        }]);
        avatarState.avatarMesh.position = { x: 0, y: 0, z: 0 };
        interactionRuntime.updateFromViewer();
        await vi.waitFor(() => expect(behaviorRuntime.trigger).toHaveBeenCalledTimes(1));
        interactionRuntime.updateFromViewer();
        await Promise.resolve();
        expect(behaviorRuntime.trigger).toHaveBeenCalledTimes(1);
        avatarState.avatarMesh.position = { x: 8, y: 0, z: 0 };
        interactionRuntime.updateFromViewer();
        await Promise.resolve();
        interactionRuntime.updateFromViewer();
        expect(behaviorRuntime.trigger).toHaveBeenCalledTimes(1);
    });

    it('follows a moved playerRig when the avatar mesh is a child with a local offset', () => {
        sceneObjects.push(meshAt('switch-1', 10, 0, 0));
        interactionRuntime.replaceAll([{
            id: 'ip-switch',
            khetId: 'switch-1',
            label: 'Toggle lamp',
            localOffset: [0, 0, 0],
            range: 2,
            trigger: 'use',
            action: { kind: 'emit', event: 'toggle_emissive', targetKhetId: 'lamp-1' },
        }]);

        const playerRig = new THREE.Group();
        playerRig.position.set(0, 0, 0);
        const avatarMesh = new THREE.Object3D();
        avatarMesh.position.set(0, -0.85, 0);
        playerRig.add(avatarMesh);
        viewerState.playerRig = playerRig;
        avatarState.avatarMesh = avatarMesh;

        expect(interactionRuntime.nearestUsePoint()).toBeNull();
        expect(hintForActiveInteraction()).toBeNull();

        playerRig.position.set(10, 0.85, 0);
        playerRig.updateMatrixWorld(true);
        const nearby = interactionRuntime.nearestUsePoint();
        expect(nearby?.point?.id).toBe('ip-switch');
        expect(hintForActiveInteraction()?.text).toBe('[E] Toggle lamp');
        expect(avatarMesh.position.x).toBe(0);
        expect(avatarMesh.position.y).toBe(-0.85);
    });
});
