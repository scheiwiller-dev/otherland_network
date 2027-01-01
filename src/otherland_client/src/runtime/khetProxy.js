/**
 * Lightweight distant representations for large worlds.
 * Proxies are bounds/tint boxes; LOD loads an optional lower-res GLB.
 */
import * as THREE from 'three';
import { khetWorldBounds } from './worldLod.js';

export const DEFAULT_PROXY_TINT = 0x8899aa;

export function proxyTintOf(khet) {
    const raw = khet?.tint ?? khet?.color ?? khet?.proxyColor;
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string' && raw.trim()) {
        const parsed = Number.parseInt(raw.replace('#', ''), 16);
        if (Number.isFinite(parsed)) return parsed;
    }
    if (Array.isArray(raw) && raw.length >= 3) {
        const r = Math.round(Math.max(0, Math.min(1, Number(raw[0]) || 0)) * 255);
        const g = Math.round(Math.max(0, Math.min(1, Number(raw[1]) || 0)) * 255);
        const b = Math.round(Math.max(0, Math.min(1, Number(raw[2]) || 0)) * 255);
        return (r << 16) + (g << 8) + b;
    }
    return DEFAULT_PROXY_TINT;
}

/** Dispose geometries, materials, and nested textures on a Three.js object. */
export function disposeObject3D(object) {
    if (!object) return;
    object.traverse?.((child) => {
        child.geometry?.dispose?.();
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
            if (!material) continue;
            for (const value of Object.values(material)) {
                if (value && value.isTexture) value.dispose?.();
            }
            material.dispose?.();
        }
    });
}

export function createKhetProxyMesh(khet) {
    const bounds = khetWorldBounds(khet);
    const geometry = new THREE.BoxGeometry(
        Math.max(bounds.size[0], 0.1),
        Math.max(bounds.size[1], 0.1),
        Math.max(bounds.size[2], 0.1),
    );
    const material = new THREE.MeshBasicMaterial({
        color: proxyTintOf(khet),
        transparent: true,
        opacity: 0.72,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(bounds.center[0], bounds.center[1], bounds.center[2]);
    mesh.userData.khetId = khet?.khetId || '';
    mesh.userData.khetType = khet?.khetType || 'SceneObject';
    mesh.userData.lodLevel = 'proxy';
    mesh.userData.skipCollider = true;
    mesh.userData.isProxy = true;
    return mesh;
}

export function removeAndDisposeMesh(mesh, scene) {
    if (!mesh) return;
    const parent = mesh.parent;
    if (parent) parent.remove(mesh);
    else scene?.remove?.(mesh);
    disposeObject3D(mesh);
}
