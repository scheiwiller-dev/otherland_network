import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../avatars/avatar.js', () => ({
    avatarState: { avatarMesh: null, hasObjectPickedUp: false },
}));
vi.mock('../runtime/sceneContext.js', () => ({
    sceneObjects: [],
    viewerState: { playerRig: null, camera: null, sceneEditorActive: false },
}));
vi.mock('../runtime/behaviors.js', () => ({
    behaviorRuntime: {
        behaviors: new Map(),
        states: new Map(),
        seatedKhetId: null,
    },
}));
vi.mock('../runtime/portals.js', () => ({
    portalRuntime: { manager: null },
}));
vi.mock('../runtime/interactions.js', () => ({
    hintForActiveInteraction: vi.fn(() => null),
}));

import { avatarState } from '../avatars/avatar.js';
import { sceneObjects, viewerState } from '../runtime/sceneContext.js';
import { portalRuntime } from '../runtime/portals.js';
import { hintForActiveInteraction } from '../runtime/interactions.js';
import { playerWorldPosition, updateActionHints } from './actionHints.js';

function installDom() {
    const hint = {
        textContent: '',
        classList: { add() {}, remove() {} },
        style: { display: 'none' },
    };
    const gui = { style: { display: 'block' } };
    const legend = {
        classList: { toggle() {}, contains: () => true },
        hidden: true,
    };
    globalThis.document = {
        getElementById(id) {
            if (id === 'guiLayer') return gui;
            if (id === 'interactionHint') return hint;
            if (id === 'live-key-legend') return legend;
            if (id === 'walk-prompt') return { classList: { contains: () => true }, hidden: true };
            return null;
        },
    };
    return hint;
}

function portalAt(id, x, z, destinationLabel) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    return {
        id,
        open: true,
        position: group.position,
        definition: {
            id,
            mode: 'door',
            mobile: false,
            destinationLabel,
        },
    };
}

describe('action hints use avatar world position', () => {
    let playerRig;
    let avatarMesh;

    beforeEach(() => {
        installDom();
        sceneObjects.length = 0;
        viewerState.sceneEditorActive = false;
        hintForActiveInteraction.mockReturnValue(null);

        playerRig = new THREE.Group();
        avatarMesh = new THREE.Object3D();
        avatarMesh.position.set(0, -0.85, 0);
        playerRig.add(avatarMesh);
        viewerState.playerRig = playerRig;
        avatarState.avatarMesh = avatarMesh;

        const originPortal = portalAt('portal-origin', 0, 0, 'Origin Hall');
        const farPortal = portalAt('portal-east', 10, 0, 'East Wing');
        portalRuntime.manager = {
            portals: new Map([
                ['portal-origin', originPortal],
                ['portal-east', farPortal],
            ]),
            playerDistance(portal, position) {
                const target = portal.position || portal.definition.position;
                return Math.hypot((position.x || 0) - target.x, (position.z || 0) - target.z);
            },
        };
    });

    afterEach(() => {
        delete globalThis.document;
        portalRuntime.manager = null;
        avatarState.avatarMesh = null;
        viewerState.playerRig = null;
    });

    it('reads the moved playerRig world position instead of the local avatar offset', () => {
        playerRig.position.set(30, 1, 30);
        playerRig.updateMatrixWorld(true);
        const world = playerWorldPosition();
        expect(world.x).toBeCloseTo(30);
        expect(world.z).toBeCloseTo(30);
        expect(avatarMesh.position.x).toBe(0);
        expect(avatarMesh.position.z).toBe(0);
    });

    it('clears hints when far away and picks the true nearby portal', async () => {
        playerRig.position.set(30, 1, 30);
        playerRig.updateMatrixWorld(true);
        expect(await updateActionHints()).toBeNull();

        playerRig.position.set(10, 1, 0);
        playerRig.updateMatrixWorld(true);
        const nearby = await updateActionHints();
        expect(nearby?.kind).toBe('portal-door');
        expect(nearby?.text).toBe('[F] Enter East Wing');
    });

    it('picks the true nearby interaction from the world-space player pose', async () => {
        hintForActiveInteraction.mockImplementation(() => {
            const world = playerWorldPosition();
            if (!world) return null;
            const dist = Math.hypot(world.x - 10, world.z - 0);
            if (dist > 2) return null;
            return { kind: 'interaction', text: '[E] Toggle lamp', point: { label: 'Toggle lamp' } };
        });
        portalRuntime.manager.portals.clear();

        playerRig.position.set(30, 1, 30);
        playerRig.updateMatrixWorld(true);
        expect(await updateActionHints()).toBeNull();

        playerRig.position.set(10, 1, 0);
        playerRig.updateMatrixWorld(true);
        const nearby = await updateActionHints();
        expect(nearby?.kind).toBe('interaction');
        expect(nearby?.text).toBe('[E] Toggle lamp');
    });
});
