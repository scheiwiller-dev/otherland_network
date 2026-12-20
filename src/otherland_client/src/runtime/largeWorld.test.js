import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
    WorldStreamingManager,
    createAssetLOD,
    createInstancedGroup,
    viewDistanceForRadius,
} from './largeWorld.js';

function propAt(x, z, size = 1) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size));
    mesh.position.set(x, 0, z);
    return mesh;
}

describe('large world helpers', () => {
    it('scales view distance with object radius', () => {
        expect(viewDistanceForRadius(1)).toBeLessThan(viewDistanceForRadius(8));
        expect(viewDistanceForRadius(0)).toBe(60);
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
