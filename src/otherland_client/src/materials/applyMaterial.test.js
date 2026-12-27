import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { applyMaterialConfig, isAccentSubmesh, resetObjectMaterial } from './applyMaterial.js';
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

    it('preserves glass, canvas, books, trim, and emissive accents when applying a primary material', async () => {
        clearProceduralTextureCache();
        const root = new THREE.Group();
        const wall = new THREE.Mesh(
            new THREE.BoxGeometry(4, 3, 0.25),
            new THREE.MeshStandardMaterial({ color: 0xe6ddd0, name: 'wall' }),
        );
        wall.name = 'wall';
        const glass = new THREE.Mesh(
            new THREE.BoxGeometry(1.6, 1.2, 0.04),
            new THREE.MeshStandardMaterial({
                color: 0xa8d4e6,
                transparent: true,
                opacity: 0.32,
                name: 'glass',
            }),
        );
        glass.name = 'glass';
        const canvas = new THREE.Mesh(
            new THREE.BoxGeometry(1, 0.7, 0.02),
            new THREE.MeshStandardMaterial({ color: 0xf4efe6, name: 'canvas' }),
        );
        canvas.name = 'canvas';
        canvas.userData.imageCanvas = true;
        const book = new THREE.Mesh(
            new THREE.BoxGeometry(0.08, 0.28, 0.22),
            new THREE.MeshStandardMaterial({ color: 0xb56a4c, name: 'clay' }),
        );
        book.name = 'book-1';
        const trim = new THREE.Mesh(
            new THREE.BoxGeometry(0.08, 1.2, 0.28),
            new THREE.MeshStandardMaterial({ color: 0x6b4a32, name: 'trim' }),
        );
        trim.name = 'left-trim';
        const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 12, 10),
            new THREE.MeshStandardMaterial({
                color: 0xffe2a8,
                emissive: 0xffe2a8,
                emissiveIntensity: 0.85,
                name: 'glow',
            }),
        );
        bulb.name = 'orb';
        root.add(wall, glass, canvas, book, trim, bulb);

        expect(isAccentSubmesh(glass)).toBe(true);
        expect(isAccentSubmesh(canvas)).toBe(true);
        expect(isAccentSubmesh(book)).toBe(true);
        expect(isAccentSubmesh(trim)).toBe(true);
        expect(isAccentSubmesh(bulb)).toBe(true);
        expect(isAccentSubmesh(wall)).toBe(false);

        const glassOpacity = glass.material.opacity;
        const canvasColor = canvas.material.color.getHex();
        const bookColor = book.material.color.getHex();
        const trimColor = trim.material.color.getHex();
        const bulbEmissive = bulb.material.emissive.getHex();

        await applyMaterialConfig(root, configFromPreset('brick'), {
            originalSize: [4, 3, 0.25],
            scale: [1, 1, 1],
        });

        expect(wall.material.map).toBeTruthy();
        expect(glass.material.transparent).toBe(true);
        expect(glass.material.opacity).toBeCloseTo(glassOpacity);
        expect(glass.material.map).toBeFalsy();
        expect(canvas.material.color.getHex()).toBe(canvasColor);
        expect(book.material.color.getHex()).toBe(bookColor);
        expect(trim.material.color.getHex()).toBe(trimColor);
        expect(bulb.material.emissive.getHex()).toBe(bulbEmissive);
        expect(bulb.material.emissiveIntensity).toBeGreaterThan(0.5);
    });
});
