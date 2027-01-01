/**
 * Placeable point and spot lights. Metadata stays tiny; meshes are local fixtures.
 */
import * as THREE from 'three';
import { viewerState } from './sceneContext.js';
import {
    LIGHT_CULL_DISTANCE,
    fixtureDefaults,
    normalizeWorldLight,
    serializeLightList,
    shadowLightIds,
} from '../lights/definition.js';
import { hexToInt } from './atmosphere.js';

function fixtureMesh(light) {
    const group = new THREE.Group();
    group.name = `light-${light.lightId}`;
    group.userData.lightId = light.lightId;
    const color = hexToInt(light.emissive || light.color);
    if (light.fixture === 'wall-sconce') {
        const plate = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.28, 0.08),
            new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: 0.4, roughness: 0.5 }),
        );
        const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.08, 12, 10),
            new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8 }),
        );
        bulb.position.z = 0.08;
        group.add(plate, bulb);
    } else if (light.fixture === 'crystal-orb') {
        group.add(new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 16, 12),
            new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, transparent: true, opacity: 0.85 }),
        ));
    } else if (light.kind === 'spot') {
        const housing = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.18, 0.22, 12),
            new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.5, roughness: 0.4 }),
        );
        housing.rotation.x = Math.PI / 2;
        group.add(housing);
    } else {
        const stand = new THREE.Mesh(
            new THREE.CylinderGeometry(0.04, 0.08, 0.7, 10),
            new THREE.MeshStandardMaterial({ color: 0x4a3a2a }),
        );
        stand.position.y = 0.35;
        const shade = new THREE.Mesh(
            new THREE.SphereGeometry(0.14, 14, 10),
            new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9 }),
        );
        shade.position.y = 0.78;
        group.add(stand, shade);
    }
    return group;
}

function createLightObject(light) {
    const color = hexToInt(light.color);
    if (light.kind === 'spot') {
        const spot = new THREE.SpotLight(color, light.intensity, light.distance, light.angle, light.penumbra, 1.4);
        spot.position.set(0, 0, 0);
        const target = new THREE.Object3D();
        target.position.set(0, -1, 0);
        spot.add(target);
        spot.target = target;
        return spot;
    }
    return new THREE.PointLight(color, light.intensity, light.distance, 1.6);
}

class WorldLightManager {
    constructor() {
        this.lights = new Map();
    }

    definitions() {
        return [...this.lights.values()].map((entry) => ({ ...entry.meta }));
    }

    selectableMeshes() {
        return [...this.lights.values()].map((entry) => entry.group);
    }

    findLightRoot(object) {
        let current = object;
        while (current) {
            if (current.userData?.lightId) return current;
            current = current.parent;
        }
        return null;
    }

    getLight(lightId) {
        return this.lights.get(lightId) || null;
    }

    snapshot(lightId) {
        const entry = this.lights.get(lightId);
        return entry ? { ...entry.meta } : null;
    }

    addLight(input, { scene = viewerState.scene } = {}) {
        const meta = normalizeWorldLight({
            ...fixtureDefaults(input?.fixture),
            ...input,
            lightId: input?.lightId || `light-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        });
        this.removeLight(meta.lightId, { scene });
        const group = fixtureMesh(meta);
        const light = createLightObject(meta);
        group.add(light);
        group.position.set(...meta.position);
        group.rotation.set(...meta.rotation);
        scene?.add(group);
        this.lights.set(meta.lightId, { meta, group, light });
        this.updateCulling();
        return { ...meta, group };
    }

    updateLight(lightId, patch = {}) {
        const entry = this.lights.get(lightId);
        if (!entry) return null;
        const meta = normalizeWorldLight({ ...entry.meta, ...patch, lightId });
        entry.meta = meta;
        entry.group.position.set(...meta.position);
        entry.group.rotation.set(...meta.rotation);
        entry.light.color.set(meta.color);
        entry.light.intensity = meta.intensity;
        if (patch.enabled != null) meta.enabled = Boolean(patch.enabled);
        entry.light.distance = meta.distance;
        if (entry.light.isSpotLight) {
            entry.light.angle = meta.angle;
            entry.light.penumbra = meta.penumbra;
        }
        entry.group.traverse((child) => {
            if (child.isMesh && child.material?.emissive) {
                child.material.emissive.set(meta.emissive);
                child.material.color.set(meta.emissive);
            }
        });
        this.updateCulling();
        return { ...meta, group: entry.group };
    }

    removeLight(lightId, { scene = viewerState.scene } = {}) {
        const entry = this.lights.get(lightId);
        if (!entry) return false;
        scene?.remove(entry.group);
        entry.group.traverse((child) => {
            child.geometry?.dispose?.();
            if (child.material) {
                if (Array.isArray(child.material)) child.material.forEach((mat) => mat.dispose?.());
                else child.material.dispose?.();
            }
        });
        this.lights.delete(lightId);
        return true;
    }

    replaceAll(list, options) {
        this.clear(options);
        for (const light of serializeLightList(list)) this.addLight(light, options);
    }

    clear({ scene = viewerState.scene } = {}) {
        for (const id of [...this.lights.keys()]) this.removeLight(id, { scene });
    }

    updateCulling(camera = viewerState.camera) {
        const cameraPosition = camera?.position || null;
        const shadows = shadowLightIds(this.definitions(), cameraPosition);
        for (const entry of this.lights.values()) {
            const dx = cameraPosition ? entry.meta.position[0] - cameraPosition.x : 0;
            const dy = cameraPosition ? entry.meta.position[1] - cameraPosition.y : 0;
            const dz = cameraPosition ? entry.meta.position[2] - cameraPosition.z : 0;
            const dist = Math.hypot(dx, dy, dz);
            const inRange = !cameraPosition || dist <= Math.max(LIGHT_CULL_DISTANCE, entry.meta.distance + 8);
            const switchedOn = entry.meta.enabled !== false;
            entry.light.visible = inRange && switchedOn;
            entry.light.castShadow = Boolean(entry.light.visible && entry.meta.castShadow && shadows.has(entry.meta.lightId));
            if (entry.light.shadow) {
                entry.light.shadow.mapSize.set(512, 512);
            }
        }
    }
}

export const worldLightRuntime = {
    manager: null,
    ensure() {
        if (!this.manager) this.manager = new WorldLightManager();
        return this.manager;
    },
    definitions() {
        return this.manager?.definitions() || [];
    },
    snapshot(lightId) {
        return this.manager?.snapshot(lightId) || null;
    },
    async persist() {
        const { persistLightsForNode } = await import('../lights/persist.js');
        const { nodeSettings } = await import('./nodeState.js');
        return persistLightsForNode(this.definitions(), {
            nodeType: nodeSettings.nodeType,
            canBuild: nodeSettings.canBuild,
            getActor: async () => {
                const { getUserNodeActor } = await import('../nodes/nodeManager.js');
                return getUserNodeActor();
            },
        });
    },
    async syncWorld() {
        this.ensure();
        const { loadLightsForNode } = await import('../lights/persist.js');
        const { nodeSettings } = await import('./nodeState.js');
        const { online } = await import('../network/peermesh.js');
        const lights = await loadLightsForNode({
            nodeType: nodeSettings.nodeType,
            peerLights: online.lights || [],
            getActor: async () => {
                const { getUserNodeActor } = await import('../nodes/nodeManager.js');
                return getUserNodeActor();
            },
        });
        this.manager.replaceAll(lights);
        return lights;
    },
    placeFixture(fixture, pose = {}) {
        this.ensure();
        return this.manager.addLight({ fixture, ...pose });
    },
};
