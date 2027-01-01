/**
 * Browser-friendly large-world helpers.
 * Small TreeHouses keep every object visible; larger spaces cull by radius-scaled distance.
 */
import * as THREE from 'three';

export const SMALL_WORLD_LIMIT = 24;
export const BASE_VIEW_DISTANCE = 60;
export const RADIUS_VIEW_SCALE = 10;
export const DETAIL_DISTANCE = 48;
export const SMALL_PROP_RADIUS = 1.5;

/**
 * View distance for radius.
 * @param {Array} radius
 * @param {object} options Fields: baseViewDistance, radiusScale.
 * @returns {void}
 */
export function viewDistanceForRadius(radius, {
    baseViewDistance = BASE_VIEW_DISTANCE,
    radiusScale = RADIUS_VIEW_SCALE,
} = {}) {
    const r = Math.max(0, Number(radius) || 0);
    return baseViewDistance + r * radiusScale;
}

/**
 * Lod visibility.
 * @param {object} options Fields: radius, distance, smallWorld, viewDistance, detailDistance.
 * @returns {void}
 */
export function lodVisibility({
    radius = 1,
    distance = 0,
    smallWorld = false,
    viewDistance = BASE_VIEW_DISTANCE,
    detailDistance = DETAIL_DISTANCE,
} = {}) {
    if (smallWorld) return true;
    if (distance > viewDistance + radius) return false;
    if (radius < SMALL_PROP_RADIUS && distance > detailDistance) return false;
    return true;
}

/**
 * Bounding radius of.
 * @param {*} object
 * @returns {number}
 */
export function boundingRadiusOf(object) {
    if (!object) return 1;
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return 1;
    const size = box.getSize(new THREE.Vector3());
    return Math.max(size.length() / 2, 0.25);
}

/**
 * World Streaming Manager helper.
 */
export class WorldStreamingManager {
    constructor({
        smallWorldLimit = SMALL_WORLD_LIMIT,
        baseViewDistance = BASE_VIEW_DISTANCE,
        radiusScale = RADIUS_VIEW_SCALE,
    } = {}) {
        this.smallWorldLimit = smallWorldLimit;
        this.baseViewDistance = baseViewDistance;
        this.radiusScale = radiusScale;
        this.entries = new Map();
        this.forceVisible = false;
    }

    register(object, { radius, viewDistance } = {}) {
        if (!object) return null;
        const resolvedRadius = Number.isFinite(radius) ? radius : boundingRadiusOf(object);
        const entry = {
            object,
            radius: resolvedRadius,
            viewDistance: Number.isFinite(viewDistance)
                ? viewDistance
                : viewDistanceForRadius(resolvedRadius, this),
        };
        this.entries.set(object, entry);
        return entry;
    }

    unregister(object) {
        if (!object) return;
        this.entries.delete(object);
        object.visible = object.userData?.interactionHidden !== true;
    }

    clear() {
        for (const entry of this.entries.values()) {
            if (entry.object) entry.object.visible = entry.object.userData?.interactionHidden !== true;
        }
        this.entries.clear();
    }

    update(cameraPosition) {
        if (!cameraPosition) return;
        const smallWorld = this.forceVisible || this.entries.size <= this.smallWorldLimit;
        for (const entry of this.entries.values()) {
            const object = entry.object;
            if (!object) continue;
            if (object.userData?.interactionHidden === true) {
                object.visible = false;
                continue;
            }
            if (smallWorld) {
                object.visible = true;
                continue;
            }
            const dx = object.position.x - cameraPosition.x;
            const dy = object.position.y - cameraPosition.y;
            const dz = object.position.z - cameraPosition.z;
            const distance = Math.hypot(dx, dy, dz);
            object.visible = lodVisibility({
                radius: entry.radius,
                distance,
                smallWorld: false,
                viewDistance: entry.viewDistance,
                detailDistance: this.detailDistance || DETAIL_DISTANCE,
            });
        }
    }

    get size() {
        return this.entries.size;
    }
}

export const worldStreaming = new WorldStreamingManager();

/**
 * Create asset LOD.
 * @param {*} highObject
 * @param {object} options Fields: far, proxyColor.
 * @returns {void}
 */
export function createAssetLOD(highObject, { far = 40, proxyColor = 0x8899aa } = {}) {
    const lod = new THREE.LOD();
    if (highObject) lod.addLevel(highObject, 0);
    const source = highObject || new THREE.Object3D();
    const box = new THREE.Box3().setFromObject(source);
    const size = box.isEmpty() ? new THREE.Vector3(1, 1, 1) : box.getSize(new THREE.Vector3());
    const proxy = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(size.x, 0.1), Math.max(size.y, 0.1), Math.max(size.z, 0.1)),
        new THREE.MeshBasicMaterial({ color: proxyColor }),
    );
    lod.addLevel(proxy, Math.max(1, far));
    return lod;
}

/**
 * Create instanced group.
 * @param {number} geometry
 * @param {*} material
 * @param {Array} transforms
 * @returns {*}
 */
export function createInstancedGroup(geometry, material, transforms = []) {
    const count = Array.isArray(transforms) ? transforms.length : 0;
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(count, 1));
    mesh.count = count;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
        const transform = transforms[i] || {};
        const position = transform.position || [0, 0, 0];
        const rotation = transform.rotation || [0, 0, 0];
        const scale = transform.scale || [1, 1, 1];
        dummy.position.set(position[0], position[1], position[2]);
        dummy.rotation.set(rotation[0], rotation[1], rotation[2]);
        dummy.scale.set(scale[0], scale[1], scale[2]);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    return mesh;
}
