import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
    loadTreehousePortals,
    saveTreehousePortals,
} from '../storage/treehouseStore.js';
import { PortalManager, normalizePortalDefinition } from './portals.js';

function memoryStorage(initial = {}) {
    const data = { ...initial };
    return {
        getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
        setItem(key, value) { data[key] = String(value); },
    };
}

function mockRenderer() {
    const size = new THREE.Vector2(800, 600);
    return {
        xr: { isPresenting: false },
        currentTarget: null,
        renders: 0,
        getDrawingBufferSize(target) { return target.copy(size); },
        getRenderTarget() { return this.currentTarget; },
        setRenderTarget(target) { this.currentTarget = target; },
        clear() {},
        render() { this.renders += 1; },
    };
}

function makeCamera(position = [0, 1.6, 6]) {
    const camera = new THREE.PerspectiveCamera(75, 800 / 600, 0.1, 200);
    camera.position.set(...position);
    camera.lookAt(position[0], position[1], position[2] - 1);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    return camera;
}

describe('portal manager', () => {
    it('normalizes door defaults and close-range hysteresis bounds', () => {
        const door = normalizePortalDefinition({ mode: 'door' });
        expect(door.mode).toBe('door');
        expect(door.destinationMode).toBe('fixed');
        expect(normalizePortalDefinition({ destinationMode: 'dialable' }).destinationMode).toBe('dialable');
        expect(door.openRange).toBe(8);
        expect(door.closeRange).toBe(10);
        expect(door.windowWidth).toBe(1.6);
        expect(door.windowHeight).toBe(2.4);
        expect(door.windowOffset).toEqual([0, 0, 0]);
        const custom = normalizePortalDefinition({
            windowWidth: 1.2,
            windowHeight: 2.2,
            windowOffset: [0.1, 0.2, -0.04],
            hostKhetId: 'door-khet',
        });
        expect(custom.width).toBe(1.2);
        expect(custom.windowOffset).toEqual([0.1, 0.2, -0.04]);
        expect(custom.hostKhetId).toBe('door-khet');
        expect(normalizePortalDefinition({ targetPortalId: 'exit-2' }).targetPortalId).toBe('exit-2');
        expect(normalizePortalDefinition({}).targetPortalId).toBe(null);
        expect(normalizePortalDefinition({ mode: 'barrier', openRange: 12, closeRange: 9 }).closeRange).toBe(12);
    });

    it('attaches a deployed mobile portal to the live scene and keeps its pane visible', () => {
        const scene = new THREE.Scene();
        const manager = new PortalManager({ scene, persist: false });
        const portal = manager.addPortal({
            mode: 'door',
            mobile: true,
            position: [0, 1.1, -2.2],
            rotation: [0, 0, 0],
            width: 1.2,
            height: 2.2,
            destinationLabel: 'Plaza',
        }, { persist: false });
        expect(portal.group.parent).toBe(scene);
        expect(portal.group.visible).toBe(true);
        expect(portal.windowMesh.visible).toBe(true);
        expect(portal.definition.width).toBe(1.2);
        expect(portal.definition.height).toBe(2.2);
        expect(portal.windowMesh.material.side).toBe(THREE.DoubleSide);
    });

    it('keeps a node door closed and preview-inactive outside closeRange', () => {
        const scene = new THREE.Scene();
        const manager = new PortalManager({ scene, persist: false });
        const door = manager.addPortal({
            mode: 'door',
            position: [0, 1.2, 0],
            targetNodeId: 'demo-node',
            destinationLabel: 'Demo Node',
        });

        manager.update({ x: 0, y: 1.2, z: 14 }, 0.016);
        expect(door.open).toBe(false);
        expect(door.previewActive).toBe(false);
        expect(door.previewScene).toBeNull();
        expect(door.renderTarget).toBeNull();
        expect(door.doorMesh.visible).toBe(true);
    });

    it('opens inside openRange, holds through hysteresis, and drops the preview after closeRange', () => {
        const scene = new THREE.Scene();
        const renderer = mockRenderer();
        const camera = makeCamera([0, 1.6, 4]);
        const manager = new PortalManager({
            scene,
            renderer,
            getCamera: () => camera,
            persist: false,
        });
        const door = manager.addPortal({
            mode: 'door',
            position: [0, 1.2, 0],
            targetNodeId: 'demo-node',
            destinationLabel: 'Demo Node',
            openRange: 8,
            closeRange: 10,
        });

        manager.update({ x: 0, y: 1.2, z: 7.2 }, 1);
        expect(door.open).toBe(true);
        expect(door.previewActive).toBe(true);
        expect(door.previewScene).toBeTruthy();

        manager.update({ x: 0, y: 1.2, z: 9.1 }, 0.016);
        expect(door.open).toBe(true);
        expect(door.previewActive).toBe(true);

        const rendered = manager.renderActivePortals({ renderer, scene, camera });
        expect(rendered).toBe(1);
        expect(renderer.renders).toBe(1);
        expect(door.renderTarget).toBeTruthy();

        manager.update({ x: 0, y: 1.2, z: 11 }, 1);
        expect(door.open).toBe(false);
        expect(door.previewActive).toBe(false);
        expect(door.previewScene).toBeNull();
        expect(door.renderTarget).toBeNull();
    });

    it('skips render-target work while XR is presenting', () => {
        const scene = new THREE.Scene();
        const renderer = mockRenderer();
        renderer.xr.isPresenting = true;
        const camera = makeCamera();
        const manager = new PortalManager({ scene, renderer, getCamera: () => camera, persist: false });
        manager.addPortal({
            mode: 'barrier',
            position: [0, 1.2, 0],
            linkedPortalId: null,
        });
        manager.update({ x: 0, y: 1.2, z: 2 }, 1);
        expect(manager.renderActivePortals({ renderer, scene, camera })).toBe(0);
        expect(renderer.renders).toBe(0);
    });

    it('teleports a pose through a linked barrier pair on crossing', () => {
        const scene = new THREE.Scene();
        const teleports = [];
        const manager = new PortalManager({
            scene,
            persist: false,
            onTeleport: (pose) => teleports.push(pose),
            now: () => 1000,
        });
        const [src, dst] = manager.addLinkedPair({
            mode: 'barrier',
            origin: [0, 1.2, 0],
            destination: [12, 1.2, 0],
            destinationRotation: [0, Math.PI, 0],
        });

        manager.update({ x: 0, y: 1.2, z: 0.6 }, 1);
        expect(src.open).toBe(true);
        const events = manager.update({ x: 0, y: 1.2, z: -0.6 }, 0.016);
        expect(events).toHaveLength(1);
        expect(events[0].portal.id).toBe(src.id);

        const moved = manager.applyCrossing(src, {
            position: new THREE.Vector3(0, 1.2, -0.6),
            quaternion: new THREE.Quaternion(),
        });
        expect(moved.position.x).toBeCloseTo(12, 4);
        expect(teleports).toHaveLength(1);

        const again = manager.update({ x: moved.position.x, y: moved.position.y, z: moved.position.z }, 0.016);
        expect(again).toHaveLength(0);
        expect(dst.definition.linkedPortalId).toBe(src.id);
    });

    it('round-trips TreeHouse portal definitions through local storage', () => {
        const storage = memoryStorage();
        const manager = new PortalManager({ persist: true, storage });
        manager.addLinkedPair({
            mode: 'door',
            origin: [1, 1.2, 2],
            destination: [5, 1.2, -3],
            destinationLabel: 'Saved door',
        });
        const saved = loadTreehousePortals(storage);
        expect(saved).toHaveLength(2);
        expect(saved[0].destinationLabel).toBe('Saved door');
        manager.addPortal({
            mode: 'door',
            destinationLabel: 'Custom door',
            windowWidth: 1.4,
            windowHeight: 2.2,
            windowOffset: [0, 0.3, 0],
        });
        const custom = loadTreehousePortals(storage).find((item) => item.destinationLabel === 'Custom door');
        expect(custom.windowWidth).toBe(1.4);
        expect(custom.windowOffset).toEqual([0, 0.3, 0]);
        const reloaded = new PortalManager({ persist: true, storage });
        reloaded.load();
        const restoredCustom = reloaded.definitions().find((item) => item.destinationLabel === 'Custom door');
        expect(restoredCustom.windowWidth).toBe(1.4);
        expect(restoredCustom.windowOffset[1]).toBe(0.3);

        const restored = new PortalManager({ persist: true, storage });
        restored.load();
        expect(restored.definitions()).toHaveLength(3);
        saveTreehousePortals([], storage);
        expect(loadTreehousePortals(storage)).toEqual([]);
    });
});
