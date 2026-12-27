import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { StaticBatcher, canInstanceMesh, instanceKey } from './instancing.js';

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
        expect(batch).toBeInstanceOf(THREE.InstancedMesh);
        expect(batch.geometry).toBe(geometry);
        expect(batch.material).toBe(material);
        expect(batch.geometry.getAttribute('position').count).toBeGreaterThan(0);
        expect(batcher.resolve(batch, 0)).toBe('a');
        const promoted = batcher.promote('a');
        expect(promoted).toBe(a);
        expect(a.visible).toBe(true);
        a.position.x = 6;
        batcher.release('a');
        expect(a.visible).toBe(false);
    });

    it('creates InstancedMesh batches with the source geometry and material', () => {
        const scene = new THREE.Scene();
        const geometry = new THREE.BoxGeometry(2, 0.25, 4);
        const material = new THREE.MeshStandardMaterial({ color: 0xc4a574 });
        const a = block('wall-a', 0, geometry, material);
        const b = block('wall-b', 4, geometry, material);
        scene.add(a, b);
        const batcher = new StaticBatcher();
        batcher.rebuild([a, b], scene);
        expect(batcher.batches).toHaveLength(1);
        const batch = batcher.batches[0];
        expect(batch.geometry).toBeTruthy();
        expect(batch.geometry.getAttribute('position')).toBeTruthy();
        expect(batch.geometry.getAttribute('position').count).toBeGreaterThan(0);
        expect(batch.material).toBe(material);
        expect(batch.material.color.getHex()).toBe(0xc4a574);
        expect(a.visible).toBe(false);
        expect(b.visible).toBe(false);
    });

    it('does not merge distinct shapes that share a bounding box', () => {
        const scene = new THREE.Scene();
        const material = new THREE.MeshStandardMaterial({ color: 0x888888 });
        const boxA = block('box-a', 0, new THREE.BoxGeometry(1, 1, 1), material);
        const boxB = block('box-b', 2, new THREE.BoxGeometry(1, 1, 1), material);
        const cylA = block('cyl-a', 4, new THREE.CylinderGeometry(0.5, 0.5, 1, 16), material);
        const cylB = block('cyl-b', 6, new THREE.CylinderGeometry(0.5, 0.5, 1, 16), material);
        scene.add(boxA, boxB, cylA, cylB);
        expect(instanceKey(boxA)).not.toBe(instanceKey(cylA));
        const batcher = new StaticBatcher();
        const stats = batcher.rebuild([boxA, boxB, cylA, cylB], scene);
        expect(stats.batches).toBe(2);
        expect(stats.instances).toBe(4);
        for (const batch of batcher.batches) {
            expect(batch.geometry.getAttribute('position').count).toBeGreaterThan(0);
            expect(batch.material).toBe(material);
        }
        const keys = new Set(batcher.batches.map((batch) => batch.userData.batchKey));
        expect(keys.size).toBe(2);
    });

    it('skips meshes that use material arrays', () => {
        const scene = new THREE.Scene();
        const geometry = new THREE.BoxGeometry(1, 1, 1);
        const materials = [
            new THREE.MeshBasicMaterial({ color: 0xff0000 }),
            new THREE.MeshBasicMaterial({ color: 0x00ff00 }),
        ];
        const a = block('multi-a', 0, geometry, materials);
        const b = block('multi-b', 2, geometry, materials);
        scene.add(a, b);
        expect(canInstanceMesh(a)).toBe(false);
        const batcher = new StaticBatcher();
        const stats = batcher.rebuild([a, b], scene);
        expect(stats.batches).toBe(0);
        expect(a.visible).toBe(true);
        expect(b.visible).toBe(true);
    });
});
