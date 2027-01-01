/**
 * Built-in Object-to-Object target actions. Materials are cloned before
 * mutation so shared GLB looks stay isolated, and original emissive /
 * visibility / collider state is restored cleanly.
 */
import * as THREE from 'three';
import {
    clampLuminosity,
    DEFAULT_EMISSIVE_COLOR,
    DEFAULT_LUMINOSITY,
    isBuiltinEmitEvent,
    normalizeEmissiveColor,
} from './emitEvents.js';

function eachMaterial(mesh, fn) {
    const list = Array.isArray(mesh?.material) ? mesh.material : [mesh?.material];
    for (const material of list) {
        if (material) fn(material);
    }
}

function cloneMaterial(material) {
    if (!material) return new THREE.MeshStandardMaterial();
    if (typeof material.clone === 'function') {
        const cloned = material.clone();
        cloned.userData = { ...(material.userData || {}), interactionClone: true };
        return cloned;
    }
    return new THREE.MeshStandardMaterial();
}

function materialUsedElsewhere(material, ownerMesh, roots = []) {
    if (!material) return false;
    let shared = false;
    const visit = (root) => {
        if (!root || typeof root.traverse !== 'function') return;
        root.traverse((child) => {
            if (shared || !child?.isMesh || child === ownerMesh) return;
            const list = Array.isArray(child.material) ? child.material : [child.material];
            if (list.includes(material)) shared = true;
        });
    };
    for (const root of roots) visit(root);
    return shared;
}

export function isolateMeshMaterials(mesh, roots = []) {
    if (!mesh?.isMesh) return mesh;
    const isolateOne = (material) => {
        if (!material) return material;
        if (material.userData?.interactionClone) return material;
        if (!materialUsedElsewhere(material, mesh, roots) && material.userData?.otherlandClone) {
            return material;
        }
        if (!materialUsedElsewhere(material, mesh, roots)) return material;
        return cloneMaterial(material);
    };
    if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(isolateOne);
    } else {
        mesh.material = isolateOne(mesh.material);
    }
    return mesh;
}

function snapshotEmissive(mesh) {
    if (!mesh?.isMesh || mesh.userData.interactionEmissiveOriginal) return;
    const originals = [];
    eachMaterial(mesh, (material) => {
        originals.push({
            emissive: material.emissive ? material.emissive.getHex() : 0x000000,
            emissiveIntensity: material.emissiveIntensity ?? 1,
            hadEmissive: Boolean(material.emissive),
        });
    });
    mesh.userData.interactionEmissiveOriginal = originals;
}

function restoreEmissive(mesh) {
    if (!mesh?.isMesh) return;
    const originals = mesh.userData.interactionEmissiveOriginal;
    if (!originals) return;
    let index = 0;
    eachMaterial(mesh, (material) => {
        const original = originals[index] || originals[0];
        index += 1;
        if (!original) return;
        if (material.emissive) material.emissive.setHex(original.emissive);
        if ('emissiveIntensity' in material) material.emissiveIntensity = original.emissiveIntensity;
        material.needsUpdate = true;
    });
}

function paintEmissive(mesh, { intensity, color }) {
    const hex = normalizeEmissiveColor(color, DEFAULT_EMISSIVE_COLOR);
    eachMaterial(mesh, (material) => {
        if (!material.emissive && material.color) {
            material.emissive = new THREE.Color(hex);
        }
        if (material.emissive) material.emissive.set(hex);
        if ('emissiveIntensity' in material) material.emissiveIntensity = intensity;
        material.needsUpdate = true;
    });
}

export function applyEmissiveToObject(root, {
    on = true,
    intensity = DEFAULT_LUMINOSITY,
    color = DEFAULT_EMISSIVE_COLOR,
    sceneRoots = [],
} = {}) {
    if (!root) return { on: false, intensity: 0, color: DEFAULT_EMISSIVE_COLOR };
    const nextIntensity = on ? clampLuminosity(intensity) : 0;
    const nextColor = normalizeEmissiveColor(color, DEFAULT_EMISSIVE_COLOR);
    const visit = (mesh) => {
        if (!mesh?.isMesh) return;
        isolateMeshMaterials(mesh, sceneRoots);
        snapshotEmissive(mesh);
        if (on && nextIntensity > 0) paintEmissive(mesh, { intensity: nextIntensity, color: nextColor });
        else restoreEmissive(mesh);
    };
    if (typeof root.traverse === 'function') root.traverse(visit);
    else visit(root);
    return { on: Boolean(on && nextIntensity > 0), intensity: nextIntensity, color: nextColor };
}

export function setColliderEnabled(mesh, enabled, world = null) {
    const body = mesh?.userData?.body;
    if (!body) return false;
    const handle = body.userData?.colliderHandle;
    const collider = handle != null ? world?.getCollider?.(handle) : null;
    if (collider?.setEnabled) {
        collider.setEnabled(Boolean(enabled));
        return true;
    }
    if (typeof body.setEnabled === 'function') {
        body.setEnabled(Boolean(enabled));
        return true;
    }
    return false;
}

export function applyVisibilityToObject(root, visible, { world = null } = {}) {
    if (!root) return false;
    if (root.userData.interactionVisibleOriginal == null) {
        root.userData.interactionVisibleOriginal = root.visible !== false;
        root.userData.interactionColliderOriginal = true;
    }
    root.visible = Boolean(visible);
    root.userData.interactionHidden = !Boolean(visible);
    setColliderEnabled(root, Boolean(visible), world);
    return root.visible;
}

function doorClosedPose(mesh) {
    if (!mesh.userData.behaviorClosed && !mesh.userData.interactionDoorClosed) {
        mesh.userData.interactionDoorClosed = {
            position: mesh.position?.clone?.() || { ...mesh.position },
            rotation: mesh.rotation?.clone?.() || { ...mesh.rotation },
        };
    }
    return mesh.userData.behaviorClosed || mesh.userData.interactionDoorClosed;
}

export function applyDoorOpenToObject(mesh, open, {
    doorMotion = 'swing',
    world = null,
} = {}) {
    if (!mesh) return false;
    const closed = doorClosedPose(mesh);
    const isOpen = Boolean(open);
    if (doorMotion === 'slide') {
        if (mesh.position?.copy && closed.position) mesh.position.copy(closed.position);
        if (isOpen && mesh.position) mesh.position.x += 1.1;
    } else if (mesh.rotation?.copy && closed.rotation) {
        mesh.rotation.copy(closed.rotation);
        if (isOpen) mesh.rotation.y += Math.PI / 2;
    }
    setColliderEnabled(mesh, !isOpen, world);
    mesh.userData.behaviorAnimated = true;
    const body = mesh.userData?.body;
    if (body?.setTranslation && mesh.position) {
        body.setTranslation({ x: mesh.position.x, y: mesh.position.y, z: mesh.position.z }, true);
        const q = mesh.quaternion;
        if (body.setRotation && q) body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    }
    return isOpen;
}

const modifiedLights = new Set();

export function rememberLightOriginal(light) {
    if (!light || light.isLight !== true) return light;
    if (!light.userData) light.userData = {};
    if (!light.userData.interactionLightOriginal) {
        light.userData.interactionLightOriginal = {
            visible: light.visible !== false,
            intensity: Number.isFinite(light.intensity) ? light.intensity : 1,
        };
    }
    modifiedLights.add(light);
    return light;
}

export function applyWorldLightEnabled(light, on) {
    if (!light) return false;
    rememberLightOriginal(light);
    light.visible = Boolean(on);
    return light.visible;
}

export function restoreModifiedLights() {
    for (const light of modifiedLights) {
        const original = light?.userData?.interactionLightOriginal;
        if (!original) continue;
        light.visible = original.visible !== false;
        if (original.intensity != null) light.intensity = original.intensity;
        delete light.userData.interactionLightOriginal;
    }
    modifiedLights.clear();
}

export function modifiedLightIds() {
    return [...modifiedLights]
        .map((light) => light?.userData?.lightId)
        .filter(Boolean);
}

export function associatedLightIds(mesh, khet = {}, lights = []) {
    const ids = new Set();
    const push = (value) => {
        const id = String(value || '').trim();
        if (id) ids.add(id);
    };
    push(mesh?.userData?.lightId);
    push(mesh?.userData?.linkedLightId);
    for (const id of mesh?.userData?.linkedLightIds || []) push(id);
    push(khet.lightId);
    push(khet.linkedLightId);
    for (const id of khet.linkedLightIds || []) push(id);
    if (mesh && typeof mesh.traverse === 'function') {
        mesh.traverse((child) => {
            push(child?.userData?.lightId);
            if (child?.isLight && child.userData?.lightId) push(child.userData.lightId);
        });
    }
    const khetId = mesh?.userData?.khetId || khet.khetId;
    for (const light of Array.isArray(lights) ? lights : []) {
        if (light?.lightId && (light.lightId === khetId || light.khetId === khetId)) {
            ids.add(light.lightId);
        }
    }
    return [...ids];
}

export function defaultObjectState() {
    return {
        luminosityOn: false,
        intensity: DEFAULT_LUMINOSITY,
        color: DEFAULT_EMISSIVE_COLOR,
        visible: true,
        doorOpen: false,
        lightOn: true,
    };
}

export function nextToggleState(current, key, explicit) {
    if (explicit === true || explicit === false) return Boolean(explicit);
    return !current?.[key];
}

export function resolveBuiltinEvent(event) {
    return isBuiltinEmitEvent(event) ? event : 'custom';
}
