/**
 * Floating Library preview turntable beside the spatial VR menu.
 * Previous preview geometries, materials, and textures are disposed on switch/close.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getLibraryBytes, getLibraryEntry } from '../library/store.js';
import { fetchRemoteGlb } from '../library/remote.js';
import { resolveLibraryGlb } from '../library/resolve.js';
import { toArrayBuffer } from '../library/bytes.js';

export const PREVIEW_RADIUS = 0.35;
export const PREVIEW_SPIN_SPEED = 0.6;

export function disposeObject3D(object) {
    if (!object) return;
    object.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (!child.material) return;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
            if (!material) continue;
            for (const value of Object.values(material)) {
                if (value && value.isTexture) value.dispose();
            }
            material.dispose();
        }
    });
}

export function normalizeToRadius(object, radius = PREVIEW_RADIUS) {
    const box = new THREE.Box3().setFromObject(object);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    object.position.sub(center);
    const current = Math.max(size.x, size.y, size.z, 1e-4) / 2;
    const scale = radius / current;
    object.scale.multiplyScalar(scale);
    return scale;
}

function parseGlb(buffer) {
    const loader = new GLTFLoader();
    return new Promise((resolve, reject) => {
        loader.parse(buffer, '', resolve, (error) => {
            reject(error instanceof Error ? error : new Error('Could not parse Library preview'));
        });
    });
}

export function createPreviewPlinth({ scene } = {}) {
    const group = new THREE.Group();
    group.name = 'vr-library-plinth';
    group.visible = false;

    const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.26, 0.04, 24),
        new THREE.MeshStandardMaterial({ color: 0x1b2836, metalness: 0.2, roughness: 0.55 }),
    );
    stand.position.y = -0.28;
    group.add(stand);

    const spinner = new THREE.Group();
    group.add(spinner);

    let currentId = null;
    let loadToken = 0;
    let previewRoot = null;
    let loadingId = null;

    if (scene) scene.add(group);

    function clearPreview() {
        if (previewRoot) {
            spinner.remove(previewRoot);
            disposeObject3D(previewRoot);
            previewRoot = null;
        }
        currentId = null;
    }

    async function loadEntry(entryId) {
        if (!entryId) {
            hide();
            return false;
        }
        if (entryId === currentId && previewRoot) {
            group.visible = true;
            return true;
        }
        if (entryId === loadingId) {
            return false;
        }
        const token = ++loadToken;
        clearPreview();
        currentId = entryId;
        loadingId = entryId;
        try {
            const entry = await getLibraryEntry(entryId);
            const resolved = await resolveLibraryGlb(entry, {
                getBytes: getLibraryBytes,
                fetchGlb: fetchRemoteGlb,
            });
            if (token !== loadToken) return false;
            if (!resolved.ok) {
                hide();
                return false;
            }
            const gltf = await parseGlb(toArrayBuffer(resolved.bytes));
            if (token !== loadToken) {
                disposeObject3D(gltf.scene);
                return false;
            }
            previewRoot = gltf.scene;
            normalizeToRadius(previewRoot, PREVIEW_RADIUS);
            spinner.add(previewRoot);
            group.visible = true;
            loadingId = null;
            return true;
        } catch {
            if (token === loadToken) {
                loadingId = null;
                hide();
            }
            return false;
        }
    }

    function placeBesideMenu(menuGroup) {
        if (!menuGroup) return;
        const offset = new THREE.Vector3(0.82, -0.05, 0.05);
        offset.applyQuaternion(menuGroup.quaternion);
        group.position.copy(menuGroup.position).add(offset);
        group.quaternion.copy(menuGroup.quaternion);
    }

    function update(dt = 1 / 60) {
        if (!group.visible) return;
        spinner.rotation.y += PREVIEW_SPIN_SPEED * dt;
    }

    function hide() {
        loadToken += 1;
        loadingId = null;
        group.visible = false;
        clearPreview();
    }

    function dispose() {
        hide();
        disposeObject3D(stand);
        group.parent?.remove(group);
    }

    return {
        group,
        loadEntry,
        placeBesideMenu,
        update,
        hide,
        dispose,
        getCurrentId() { return currentId; },
        getPreviewRoot() { return previewRoot; },
    };
}
