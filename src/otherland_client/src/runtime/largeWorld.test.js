import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
    WorldStreamingManager,
    createAssetLOD,
    createInstancedGroup,
    lodVisibility,
    viewDistanceForRadius,
} from './largeWorld.js';
import { applyVisibilityToObject } from '../interactions/targetActions.js';

function propAt(x, z, size = 1) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size));
    mesh.position.set(x, 0, z);
    return mesh;
}

describe('large world helpers', () => {
    it('scales view distance with object radius', () => {
        expect(viewDistanceForRadius(1)).toBeLessThan(viewDistanceForRadius(8));
        expect(viewDistanceForRadius(0)).toBe(60);
        expect(lodVisibility({ radius: 0.4, distance: 60, viewDistance: 200 })).toBe(false);
        expect(lodVisibility({ radius: 8, distance: 60, viewDistance: 200 })).toBe(true);
        expect(lodVisibility({ radius: 0.4, distance: 60, smallWorld: true })).toBe(true);
    });

    it('keeps every object visible in a small TreeHouse', () => {
        const manager = new WorldStreamingManager({ smallWorldLimit: 24 });
        const near = propAt(0, 0);
        const far = propAt(400, 0);
        manager.register(near, { radius: 1 });
        manager.register(far, { radius: 1 });
        manager.update({ x: 0, y: 0, z: 0 });
        expect(near.visible).toBe(true);
        expect(far.visible).toBe(true);
    });

    it('culls small far props in a large world while keeping landmarks', () => {
        const manager = new WorldStreamingManager({ smallWorldLimit: 2, baseViewDistance: 40, radiusScale: 8 });
        const landmark = propAt(120, 0, 20);
        const pebble = propAt(180, 0, 0.4);
        const nearby = propAt(4, 0, 1);
        manager.register(landmark, { radius: 12 });
        manager.register(pebble, { radius: 0.3 });
        manager.register(nearby, { radius: 1 });
        manager.update({ x: 0, y: 0, z: 0 });
        expect(nearby.visible).toBe(true);
        expect(landmark.visible).toBe(true);
        expect(pebble.visible).toBe(false);
    });

    it('hides small props past the detail distance while landmarks remain', () => {
        const manager = new WorldStreamingManager({ smallWorldLimit: 1, baseViewDistance: 200, radiusScale: 0 });
        const prop = propAt(60, 0, 0.4);
        const hall = propAt(60, 0, 8);
        manager.register(prop, { radius: 0.4, viewDistance: 200 });
        manager.register(hall, { radius: 6, viewDistance: 200 });
        manager.update({ x: 0, y: 0, z: 0 });
        expect(prop.visible).toBe(false);
        expect(hall.visible).toBe(true);
    });

    it('keeps interaction-hidden objects hidden across streaming updates', () => {
        const manager = new WorldStreamingManager({ smallWorldLimit: 24 });
        const lamp = propAt(0, 0);
        manager.register(lamp, { radius: 1 });
        applyVisibilityToObject(lamp, false);
        expect(lamp.visible).toBe(false);
        expect(lamp.userData.interactionHidden).toBe(true);

        manager.update({ x: 0, y: 0, z: 0 });
        expect(lamp.visible).toBe(false);

        applyVisibilityToObject(lamp, true);
        expect(lamp.userData.interactionHidden).toBe(false);
        manager.update({ x: 0, y: 0, z: 0 });
        expect(lamp.visible).toBe(true);
    });

    it('does not unhide interaction-hidden props while culling a large world', () => {
        const manager = new WorldStreamingManager({ smallWorldLimit: 1, baseViewDistance: 200, radiusScale: 0 });
        const hidden = propAt(4, 0, 1);
        const nearby = propAt(5, 0, 1);
        manager.register(hidden, { radius: 1, viewDistance: 200 });
        manager.register(nearby, { radius: 1, viewDistance: 200 });
        applyVisibilityToObject(hidden, false);
        manager.update({ x: 0, y: 0, z: 0 });
        expect(hidden.visible).toBe(false);
        expect(nearby.visible).toBe(true);
        applyVisibilityToObject(hidden, true);
        manager.update({ x: 0, y: 0, z: 0 });
        expect(hidden.visible).toBe(true);
    });

    it('wraps a mesh in LOD with a far proxy level', () => {
        const high = propAt(0, 0, 2);
        const lod = createAssetLOD(high, { far: 35 });
        expect(lod).toBeInstanceOf(THREE.LOD);
        expect(lod.levels).toHaveLength(2);
        expect(lod.levels[0].object).toBe(high);
        expect(lod.levels[1].distance).toBe(35);
    });

    it('builds one InstancedMesh for repeated transforms', () => {
        const geometry = new THREE.BoxGeometry(1, 1, 1);
        const material = new THREE.MeshBasicMaterial();
        const group = createInstancedGroup(geometry, material, [
            { position: [0, 0, 0] },
            { position: [2, 0, 0], scale: [1, 2, 1] },
            { position: [4, 0, 1] },
        ]);
        expect(group).toBeInstanceOf(THREE.InstancedMesh);
        expect(group.count).toBe(3);
        const matrix = new THREE.Matrix4();
        group.getMatrixAt(1, matrix);
        const position = new THREE.Vector3();
        position.setFromMatrixPosition(matrix);
        expect(position.x).toBeCloseTo(2);
    });
});
