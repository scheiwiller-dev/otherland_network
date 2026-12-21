/**
 * World look: sky dome presets, lighting, fog, open fallback ground, and edit grid.
 * No enclosing cube or grid walls.
 */
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { viewerState } from './sceneContext.js';
import {
    loadTreehouseEnvironment,
    saveTreehouseEnvironment,
} from '../storage/treehouseStore.js';

const SKY_NAME = 'otherland-sky-dome';
const GRID_NAME = 'otherland-edit-grid';

export const SKY_PRESETS = {
    day: {
        zenith: 0x3d8ec9,
        horizon: 0xc5e4f3,
        groundTint: 0x8ea37a,
        ambient: 0xffffff,
        sun: 0xffffff,
        fog: 0xc5e4f3,
    },
    sunset: {
        zenith: 0x3a2a62,
        horizon: 0xf0a15a,
        groundTint: 0x6b4a3a,
        ambient: 0xffd2b0,
        sun: 0xffb070,
        fog: 0xe8a06a,
    },
    night: {
        zenith: 0x070b1c,
        horizon: 0x1a2744,
        groundTint: 0x121820,
        ambient: 0x8aa0c8,
        sun: 0x9bb0d8,
        fog: 0x121a2c,
    },
    nebula: {
        zenith: 0x1a0b33,
        horizon: 0x6a3d8f,
        groundTint: 0x241433,
        ambient: 0xd2b8ff,
        sun: 0xc9a0ff,
        fog: 0x3a2458,
    },
};

export const DEFAULT_ENVIRONMENT = {
    skyPreset: 'day',
    ambientIntensity: 1,
    sunIntensity: 1,
    fogEnabled: false,
    fogDensity: 0.018,
    fogNear: 8,
    fogFar: 42,
};

export function normalizeEnvironmentSettings(input = {}) {
    const skyPreset = SKY_PRESETS[input.skyPreset] ? input.skyPreset : DEFAULT_ENVIRONMENT.skyPreset;
    const numberOr = (value, fallback) => {
        const n = Number(value);
        return Number.isFinite(n) ? n : fallback;
    };
    return {
        skyPreset,
        ambientIntensity: Math.max(0, numberOr(input.ambientIntensity, DEFAULT_ENVIRONMENT.ambientIntensity)),
        sunIntensity: Math.max(0, numberOr(input.sunIntensity, DEFAULT_ENVIRONMENT.sunIntensity)),
        fogEnabled: Boolean(input.fogEnabled),
        fogDensity: Math.max(0, numberOr(input.fogDensity, DEFAULT_ENVIRONMENT.fogDensity)),
        fogNear: Math.max(0, numberOr(input.fogNear, DEFAULT_ENVIRONMENT.fogNear)),
        fogFar: Math.max(1, numberOr(input.fogFar, DEFAULT_ENVIRONMENT.fogFar)),
    };
}

export function skyPresetColors(preset = 'day') {
    return SKY_PRESETS[preset] || SKY_PRESETS.day;
}

export function applySkyDome(scene = viewerState.scene) {
    if (!scene) return null;
    let dome = scene.getObjectByName(SKY_NAME);
    if (!dome) {
        const material = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            fog: false,
            uniforms: {
                zenith: { value: new THREE.Color(SKY_PRESETS.day.zenith) },
                horizon: { value: new THREE.Color(SKY_PRESETS.day.horizon) },
                groundTint: { value: new THREE.Color(SKY_PRESETS.day.groundTint) },
            },
            vertexShader: `
                varying vec3 vWorld;
                void main() {
                    vec4 world = modelMatrix * vec4(position, 1.0);
                    vWorld = world.xyz;
                    gl_Position = projectionMatrix * viewMatrix * world;
                }
            `,
            fragmentShader: `
                uniform vec3 zenith;
                uniform vec3 horizon;
                uniform vec3 groundTint;
                varying vec3 vWorld;
                void main() {
                    float h = normalize(vWorld).y;
                    vec3 color = h >= 0.0
                        ? mix(horizon, zenith, pow(h, 0.62))
                        : mix(horizon, groundTint, pow(-h, 0.5));
                    gl_FragColor = vec4(color, 1.0);
                }
            `,
        });
        dome = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 20), material);
        dome.name = SKY_NAME;
        dome.frustumCulled = false;
        dome.renderOrder = -1;
        scene.add(dome);
        scene.background = null;
    }
    return dome;
}

export function applyEnvironmentSettings(settings, {
    scene = viewerState.scene,
    ambientLight = viewerState.ambientLight,
    sunLight = viewerState.sunLight,
} = {}) {
    const env = normalizeEnvironmentSettings(settings);
    const colors = skyPresetColors(env.skyPreset);
    const dome = applySkyDome(scene);
    if (dome?.material?.uniforms) {
        dome.material.uniforms.zenith.value.setHex(colors.zenith);
        dome.material.uniforms.horizon.value.setHex(colors.horizon);
        dome.material.uniforms.groundTint.value.setHex(colors.groundTint);
    }
    if (ambientLight) {
        ambientLight.color.setHex(colors.ambient);
        ambientLight.intensity = env.ambientIntensity;
    }
    if (sunLight) {
        sunLight.color.setHex(colors.sun);
        sunLight.intensity = env.sunIntensity;
    }
    if (scene) {
        if (!env.fogEnabled) {
            scene.fog = null;
        } else if (env.fogDensity > 0 && env.fogNear === 0 && env.fogFar === 0) {
            scene.fog = new THREE.FogExp2(colors.fog, env.fogDensity);
        } else {
            scene.fog = new THREE.Fog(colors.fog, env.fogNear, Math.max(env.fogFar, env.fogNear + 1));
        }
        scene.traverse((object) => {
            const materials = object.material
                ? (Array.isArray(object.material) ? object.material : [object.material])
                : [];
            for (const material of materials) {
                if (material) material.needsUpdate = true;
            }
        });
    }
    viewerState.environment = env;
    return env;
}

export function loadAndApplyTreehouseEnvironment(storage) {
    const env = normalizeEnvironmentSettings(loadTreehouseEnvironment(storage));
    return applyEnvironmentSettings(env);
}

export function persistAndApplyEnvironment(settings, storage) {
    const env = normalizeEnvironmentSettings(settings);
    saveTreehouseEnvironment(env, storage);
    return applyEnvironmentSettings(env);
}

export function createOpenGround({ size = 50, color = 0x6f8f62, world = viewerState.world } = {}) {
    const geometry = new THREE.PlaneGeometry(size, size);
    const material = new THREE.MeshLambertMaterial({ color });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0;
    mesh.name = 'otherland-open-ground';

    let body = null;
    if (world) {
        const rigidBodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.05, 0);
        body = world.createRigidBody(rigidBodyDesc);
        const colliderDesc = RAPIER.ColliderDesc.cuboid(size / 2, 0.05, size / 2)
            .setFriction(0.3)
            .setRestitution(0.0);
        world.createCollider(colliderDesc, body);
        body.userData = { type: 'sceneObject' };
        mesh.userData = { body };
    }
    return { mesh, body };
}

export function ensureEditGrid(scene = viewerState.scene, size = 50) {
    if (!scene) return null;
    let grid = scene.getObjectByName(GRID_NAME);
    if (!grid) {
        grid = new THREE.GridHelper(size, size, 0x00d4ff, 0x3a4a52);
        grid.name = GRID_NAME;
        grid.position.y = 0.01;
        scene.add(grid);
    }
    return grid;
}

export function setEditGridVisible(visible, scene = viewerState.scene) {
    const grid = ensureEditGrid(scene);
    if (grid) grid.visible = Boolean(visible);
    return grid;
}

export function hideEditGrid(scene = viewerState.scene) {
    const grid = scene?.getObjectByName(GRID_NAME);
    if (grid) grid.visible = false;
}
