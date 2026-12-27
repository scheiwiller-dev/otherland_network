import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { StaticBatcher, canInstanceMesh } from './instancing.js';

function block(id, x, geometry, material) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.khetId = id;
    mesh.userData.khetType = 'SceneObject';
    mesh.position.x = x;
    mesh.updateMatrixWorld();
    return mesh;
}

describe('static instancing', () => {
    it('batches repeated static blocks and maps instanceId back to the khet', () => {
        const scene = new THREE.Scene();
        const geometry = new THREE.BoxGeometry(1, 1, 1);
        const material = new THREE.MeshBasicMaterial();
        const a = block('a', 0, geometry, material);
        const b = block('b', 2, geometry, material);
        const door = block('door', 4, geometry, material);
        door.userData.behaviorAnimated = true;
        scene.add(a, b, door);
        const batcher = new StaticBatcher();
        const stats = batcher.rebuild([a, b, door], scene);
        expect(stats.batches).toBe(1);
        expect(stats.instances).toBe(2);
        expect(canInstanceMesh(door)).toBe(false);
        expect(a.visible).toBe(false);
        const batch = batcher.batches[0];
        expect(batcher.resolve(batch, 0)).toBe('a');
        const promoted = batcher.promote('a');
        expect(promoted).toBe(a);
        expect(a.visible).toBe(true);
        a.position.x = 6;
        batcher.release('a');
        expect(a.visible).toBe(false);
    });
});
