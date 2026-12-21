import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { applyMaterialConfig, resetObjectMaterial } from './applyMaterial.js';
import { configFromPreset, defaultMaterialConfig } from './materialConfig.js';
import { clearProceduralTextureCache } from './proceduralTextures.js';

function makeSharedMesh() {
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    const root = new THREE.Group();
    root.add(a);
    root.add(b);
    return { root, a, b, material };
}

describe('apply and reset object materials', () => {
    it('clones shared materials before mutating and restores the original on reset', async () => {
        clearProceduralTextureCache();
        const { root, a, b, material } = makeSharedMesh();
        await applyMaterialConfig(root, configFromPreset('brick'), {
            originalSize: [4, 3, 0.2],
            scale: [1, 1, 1],
        });
        expect(a.material).not.toBe(material);
        expect(b.material).not.toBe(material);
        expect(a.material).not.toBe(b.material);
        expect(a.material.map).toBeTruthy();
        expect(a.material.roughness).toBeCloseTo(0.82);
        expect(material.map).toBeNull();

        resetObjectMaterial(root);
        expect(a.material).toBe(material);
        expect(b.material).toBe(material);
        expect(a.material.map).toBeNull();
    });

    it('enables transparency when opacity is below 1 and disposes owned maps on change', async () => {
        const { root, a } = makeSharedMesh();
        await applyMaterialConfig(root, configFromPreset('glass'));
        expect(a.material.transparent).toBe(true);
        expect(a.material.opacity).toBeLessThan(1);
        const firstMap = a.material.map;
        let disposed = false;
        firstMap.addEventListener('dispose', () => { disposed = true; });
        await applyMaterialConfig(root, configFromPreset('wood'));
        expect(disposed).toBe(true);
        expect(a.material.map).not.toBe(firstMap);
        await applyMaterialConfig(root, defaultMaterialConfig());
        expect(a.material.map).toBeNull();
    });

    it('auto-tiles UVs from world scale', async () => {
        const { root, a } = makeSharedMesh();
        const config = configFromPreset('brick', { uv: { repeatX: 1, repeatY: 1, autoTile: true } });
        root.scale.set(3, 1, 1);
        await applyMaterialConfig(root, config, {
            originalSize: [4, 3, 0.2],
            scale: [3, 1, 1],
        });
        expect(a.material.map.repeat.x).toBeCloseTo(3);
        expect(a.material.map.repeat.y).toBeCloseTo(1);
    });
});
