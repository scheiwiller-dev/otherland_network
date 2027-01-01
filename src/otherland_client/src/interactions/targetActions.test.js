import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
    applyDoorOpenToObject,
    applyEmissiveToObject,
    applyVisibilityToObject,
    applyWorldLightEnabled,
    isolateMeshMaterials,
    restoreModifiedLights,
} from './targetActions.js';

function meshWithMaterial(material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    const root = new THREE.Group();
    root.add(mesh);
    return { mesh, root };
}

describe('built-in target object actions', () => {
    it('toggles emissive glow and restores the original material state', () => {
        const material = new THREE.MeshStandardMaterial({
            color: 0x444444,
            emissive: 0x000000,
            emissiveIntensity: 0,
        });
        const { mesh, root } = meshWithMaterial(material);
        applyEmissiveToObject(root, { on: true, intensity: 2.2, color: '#ffaa55', sceneRoots: [root] });
        expect(mesh.material.emissive.getHex()).toBe(0xffaa55);
        expect(mesh.material.emissiveIntensity).toBe(2.2);
        applyEmissiveToObject(root, { on: false, sceneRoots: [root] });
        expect(mesh.material.emissive.getHex()).toBe(0x000000);
        expect(mesh.material.emissiveIntensity).toBe(0);
    });

    it('clones shared materials so sibling objects are not mutated', () => {
        const shared = new THREE.MeshStandardMaterial({
            color: 0x222222,
            emissive: 0x010101,
            emissiveIntensity: 0.1,
        });
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shared);
        const sibling = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shared);
        const lampRoot = new THREE.Group();
        const siblingRoot = new THREE.Group();
        lampRoot.add(lamp);
        siblingRoot.add(sibling);
        isolateMeshMaterials(lamp, [lampRoot, siblingRoot]);
        expect(lamp.material).not.toBe(shared);
        applyEmissiveToObject(lampRoot, {
            on: true,
            intensity: 3,
            color: '#ffffff',
            sceneRoots: [lampRoot, siblingRoot],
        });
        expect(lamp.material).not.toBe(sibling.material);
        expect(sibling.material.emissive.getHex()).toBe(0x010101);
        expect(sibling.material.emissiveIntensity).toBe(0.1);
        expect(lamp.material.emissiveIntensity).toBe(3);
    });

    it('toggles visibility and disables the collider when hidden', () => {
        const { root } = meshWithMaterial(new THREE.MeshStandardMaterial());
        const collider = { enabled: true, setEnabled(value) { this.enabled = Boolean(value); } };
        root.userData.body = { userData: { colliderHandle: 7 } };
        const world = { getCollider: () => collider };
        applyVisibilityToObject(root, false, { world });
        expect(root.visible).toBe(false);
        expect(root.userData.interactionHidden).toBe(true);
        expect(collider.enabled).toBe(false);
        applyVisibilityToObject(root, true, { world });
        expect(root.visible).toBe(true);
        expect(root.userData.interactionHidden).toBe(false);
        expect(collider.enabled).toBe(true);
    });

    it('opens and closes a door pose and collider', () => {
        const root = new THREE.Group();
        root.position.set(1, 0, 2);
        root.rotation.set(0, 0, 0);
        const collider = { enabled: true, setEnabled(value) { this.enabled = Boolean(value); } };
        root.userData.body = { userData: { colliderHandle: 3 } };
        const world = { getCollider: () => collider };
        applyDoorOpenToObject(root, true, { doorMotion: 'swing', world });
        expect(root.rotation.y).toBeCloseTo(Math.PI / 2);
        expect(collider.enabled).toBe(false);
        applyDoorOpenToObject(root, false, { doorMotion: 'swing', world });
        expect(root.rotation.y).toBeCloseTo(0);
        expect(collider.enabled).toBe(true);
    });

    it('records a modified THREE.Light and restores its authored visible and intensity', () => {
        const light = new THREE.PointLight(0xffffff, 1.4);
        light.visible = true;
        applyWorldLightEnabled(light, false);
        expect(light.visible).toBe(false);
        restoreModifiedLights();
        expect(light.visible).toBe(true);
        expect(light.intensity).toBe(1.4);
    });
});
