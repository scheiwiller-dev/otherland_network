/**
 * Batch static repeated meshes into InstancedMesh groups.
 * Dynamic doors, lights, screens, and portals stay individual meshes.
 */
import * as THREE from 'three';

export function canInstanceMesh(mesh) {
    if (!mesh?.isMesh || !mesh.geometry || !mesh.material) return false;
    if (Array.isArray(mesh.material)) return false;
    if (!mesh.userData?.khetId) return false;
    if (mesh.userData.dynamic || mesh.userData.behaviorAnimated) return false;
    if (mesh.userData.isPortal || mesh.userData.isScreen || mesh.userData.lightId || mesh.userData.isAvatar) return false;
    if (mesh.userData.khetType === 'MobileObject' || mesh.userData.khetType === 'Avatar') return false;
    return true;
}

export function instanceKey(mesh) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const size = mesh.geometry.boundingBox.getSize(new THREE.Vector3());
    const color = mesh.material.color?.getHexString?.() || 'plain';
    return [
        mesh.geometry.type,
        size.x.toFixed(3),
        size.y.toFixed(3),
        size.z.toFixed(3),
        mesh.material.type,
        color,
    ].join('|');
}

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
            const instanced = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.length);
            instanced.name = `instance-batch-${this.batches.length}`;
            instanced.userData.instanceKhets = [];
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

export function rebuildWorldBatches(meshes = [], scene) {
    return staticBatcher.rebuild(meshes, scene);
}

export function formatBatchStats(stats = staticBatcher.stats()) {
    return `Draws ${stats.drawCalls} · Batches ${stats.batches} · Instances ${stats.instances}`;
}
