/**
 * Batch static repeated meshes into InstancedMesh groups.
 * Dynamic doors, lights, screens, and portals stay individual meshes.
 */
import * as THREE from 'three';

/**
 * Return whether instance mesh is allowed.
 * @param {*} mesh
 * @returns {boolean}
 */
export function canInstanceMesh(mesh) {
    if (!mesh?.isMesh || !mesh.geometry || !mesh.material) return false;
    if (Array.isArray(mesh.material)) return false;
    if (!mesh.userData?.khetId) return false;
    if (mesh.userData.dynamic || mesh.userData.behaviorAnimated) return false;
    if (mesh.userData.isPortal || mesh.userData.isScreen || mesh.userData.lightId || mesh.userData.isAvatar) return false;
    if (mesh.userData.khetType === 'MobileObject' || mesh.userData.khetType === 'Avatar') return false;
    return true;
}

function geometrySignature(geometry) {
    const position = geometry?.getAttribute?.('position');
    const index = geometry?.index;
    const posCount = position?.count || 0;
    const indexCount = index ? index.count : 0;
    const samples = [];
    if (position && posCount > 0) {
        const picks = [0, Math.floor(posCount / 2), posCount - 1];
        for (const i of picks) {
            samples.push(
                position.getX(i).toFixed(3),
                position.getY(i).toFixed(3),
                position.getZ(i).toFixed(3),
            );
        }
    }
    return [
        geometry?.type || 'geometry',
        posCount,
        indexCount,
        samples.join(','),
    ].join(':');
}

/**
 * Instance key.
 * @param {*} mesh
 * @returns {Array}
 */
export function instanceKey(mesh) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const size = mesh.geometry.boundingBox.getSize(new THREE.Vector3());
    const color = mesh.material.color?.getHexString?.() || 'plain';
    const roughness = Number.isFinite(mesh.material.roughness) ? mesh.material.roughness.toFixed(2) : 'na';
    const metalness = Number.isFinite(mesh.material.metalness) ? mesh.material.metalness.toFixed(2) : 'na';
    return [
        geometrySignature(mesh.geometry),
        size.x.toFixed(3),
        size.y.toFixed(3),
        size.z.toFixed(3),
        mesh.material.type,
        color,
        roughness,
        metalness,
        mesh.material.transparent ? 't' : 'o',
    ].join('|');
}

function sourceGeometryAndMaterial(entry) {
    const mesh = entry?.mesh;
    if (!mesh?.geometry || !mesh.material || Array.isArray(mesh.material)) return null;
    const position = mesh.geometry.getAttribute?.('position');
    if (!position || position.count < 1) return null;
    return { geometry: mesh.geometry, material: mesh.material };
}

/**
 * Static Batcher helper.
 */
export class StaticBatcher {
    constructor() {
        this.batches = [];
        this.byKhet = new Map();
        this.entries = [];
    }

    clear(scene) {
        for (const batch of this.batches) {
            scene?.remove(batch);
            batch.dispose?.();
        }
        for (const records of this.byKhet.values()) {
            for (const entry of records) {
                if (entry.mesh) entry.mesh.visible = true;
            }
        }
        this.batches = [];
        this.byKhet.clear();
        this.entries = [];
    }

    rebuild(roots = [], scene) {
        this.clear(scene);
        const groups = new Map();
        const visit = (object, khetId) => {
            const id = object.userData?.khetId || khetId;
            const blocked = object.userData?.behaviorAnimated
                || object.userData?.isPortal
                || object.userData?.isScreen
                || object.userData?.lightId
                || object.userData?.isAvatar
                || object.userData?.khetType === 'Avatar'
                || object.userData?.khetType === 'MobileObject';
            if (!blocked && object.isMesh && id && object.geometry && object.material && !Array.isArray(object.material)) {
                const key = instanceKey(object);
                if (!groups.has(key)) groups.set(key, []);
                groups.get(key).push({ mesh: object, khetId: id });
            }
            object.children?.forEach((child) => visit(child, id));
        };
        for (const root of roots) {
            if (root) visit(root, root.userData?.khetId);
        }
        for (const [key, list] of groups) {
            if (list.length < 2) continue;
            const source = sourceGeometryAndMaterial(list[0]);
            if (!source) continue;
            const incompatible = list.some((entry) => !sourceGeometryAndMaterial(entry));
            if (incompatible) continue;
            const instanced = new THREE.InstancedMesh(source.geometry, source.material, list.length);
            instanced.name = `instance-batch-${this.batches.length}`;
            instanced.userData.instanceKhets = [];
            instanced.castShadow = Boolean(list[0].mesh.castShadow);
            instanced.receiveShadow = Boolean(list[0].mesh.receiveShadow);
            instanced.frustumCulled = false;
            list.forEach(({ mesh, khetId }, index) => {
                mesh.updateWorldMatrix(true, false);
                instanced.setMatrixAt(index, mesh.matrixWorld);
                mesh.visible = false;
                instanced.userData.instanceKhets[index] = khetId;
                const record = { instanced, index, mesh, key, khetId };
                this.entries.push(record);
                if (!this.byKhet.has(khetId)) this.byKhet.set(khetId, []);
                this.byKhet.get(khetId).push(record);
            });
            instanced.instanceMatrix.needsUpdate = true;
            instanced.userData.batchKey = key;
            scene?.add(instanced);
            this.batches.push(instanced);
        }
        return this.stats();
    }

    resolve(object, instanceId) {
        if (!object?.isInstancedMesh) return null;
        return object.userData.instanceKhets?.[instanceId] || null;
    }

    promote(khetId) {
        const records = this.byKhet.get(khetId) || [];
        if (!records.length) return null;
        const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
        for (const entry of records) {
            entry.mesh.visible = true;
            entry.instanced.setMatrixAt(entry.index, hidden);
            entry.instanced.instanceMatrix.needsUpdate = true;
            entry.promoted = true;
        }
        return records[0].mesh;
    }

    release(khetId) {
        const records = this.byKhet.get(khetId) || [];
        for (const entry of records) {
            entry.mesh.updateWorldMatrix(true, false);
            entry.instanced.setMatrixAt(entry.index, entry.mesh.matrixWorld);
            entry.instanced.instanceMatrix.needsUpdate = true;
            entry.mesh.visible = false;
            entry.promoted = false;
        }
    }

    stats() {
        const instances = this.batches.reduce((sum, batch) => sum + batch.count, 0);
        return {
            batches: this.batches.length,
            instances,
            drawCalls: this.batches.length,
        };
    }
}

export const staticBatcher = new StaticBatcher();

/**
 * Rebuild world batches.
 * @param {Array} meshes
 * @param {*} scene
 * @returns {*}
 */
export function rebuildWorldBatches(meshes = [], scene) {
    return staticBatcher.rebuild(meshes, scene);
}

/**
 * Format batch stats.
 * @param {Array} stats
 * @returns {*}
 */
export function formatBatchStats(stats = staticBatcher.stats()) {
    return `Draws ${stats.drawCalls} · Batches ${stats.batches} · Instances ${stats.instances}`;
}
