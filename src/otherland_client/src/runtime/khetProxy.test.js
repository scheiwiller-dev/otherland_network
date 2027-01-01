import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createKhetProxyMesh, disposeObject3D, proxyTintOf } from './khetProxy.js';

describe('khet proxy impostors', () => {
    it('builds a bounds-sized tinted box for a distant khet', () => {
        const mesh = createKhetProxyMesh({
            khetId: 'tower',
            khetType: 'SceneObject',
            position: [12, 4, -3],
            originalSize: [2, 8, 2],
            scale: [1, 1, 1],
            tint: 0x336699,
        });
        expect(mesh).toBeInstanceOf(THREE.Mesh);
        expect(mesh.userData.isProxy).toBe(true);
        expect(mesh.userData.lodLevel).toBe('proxy');
        expect(mesh.position.x).toBe(12);
        expect(mesh.geometry.parameters.width).toBeCloseTo(2);
        expect(mesh.geometry.parameters.height).toBeCloseTo(8);
        expect(proxyTintOf({ tint: '#112233' })).toBe(0x112233);
    });

    it('disposes proxy geometry and material', () => {
        const mesh = createKhetProxyMesh({
            khetId: 'rock',
            position: [0, 0, 0],
            originalSize: [1, 1, 1],
            scale: [1, 1, 1],
        });
        const geometry = mesh.geometry;
        const material = mesh.material;
        let geometryDisposed = false;
        let materialDisposed = false;
        geometry.dispose = () => { geometryDisposed = true; };
        material.dispose = () => { materialDisposed = true; };
        disposeObject3D(mesh);
        expect(geometryDisposed).toBe(true);
        expect(materialDisposed).toBe(true);
    });
});
