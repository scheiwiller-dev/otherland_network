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
import {
    ATMOSPHERE_PRESETS,
    DEFAULT_ATMOSPHERE,
    hexToInt,
    normalizeAtmosphere,
    sunDirection,
} from './atmosphere.js';

const SKY_NAME = 'otherland-sky-dome';
const STAR_NAME = 'otherland-starfield';
const GRID_NAME = 'otherland-edit-grid';

export const SKY_PRESETS = Object.fromEntries(
    Object.entries(ATMOSPHERE_PRESETS).map(([key, colors]) => [key, {
        zenith: hexToInt(colors.zenith),
        horizon: hexToInt(colors.horizon),
        groundTint: hexToInt(colors.ground),
        ambient: hexToInt(colors.ambient),
        sun: hexToInt(colors.sun),
        fog: hexToInt(colors.fog),
    }]),
);
SKY_PRESETS.nebula = SKY_PRESETS.neon;

export const DEFAULT_ENVIRONMENT = { ...DEFAULT_ATMOSPHERE };

/**
 * Normalize environment settings.
 * @param {object} input
 * @returns {void}
 */
export function normalizeEnvironmentSettings(input = {}) {
    return normalizeAtmosphere(input);
}

/**
 * Sky preset colors.
 * @param {string} preset
 * @returns {*}
 */
export function skyPresetColors(preset = 'day') {
    const key = preset === 'nebula' ? 'neon' : preset;
    return SKY_PRESETS[key] || SKY_PRESETS.day;
}

/**
 * Apply sky dome.
 * @param {*} scene
 * @returns {*|null}
 * Side effect: Mutates the Three.js or Rapier scene.
 */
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

function ensureHemisphereLight(scene = viewerState.scene) {
    if (!scene) return viewerState.hemisphereLight || null;
    if (viewerState.hemisphereLight && viewerState.hemisphereLight.parent === scene) {
        return viewerState.hemisphereLight;
    }
    const light = new THREE.HemisphereLight(0x9fd0ef, 0x6f8f62, 0.35);
    light.name = 'otherland-hemisphere';
    scene.add(light);
    viewerState.hemisphereLight = light;
    return light;
}

function ensureStarfield(scene, enabled) {
    if (!scene) return null;
    let stars = scene.getObjectByName(STAR_NAME);
    if (!enabled) {
        if (stars) stars.visible = false;
        return stars;
    }
    if (!stars) {
        const count = 700;
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
            const radius = 380 + Math.random() * 40;
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
            positions[i * 3 + 1] = Math.abs(radius * Math.cos(phi));
            positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        stars = new THREE.Points(geometry, new THREE.PointsMaterial({
            color: 0xdde7ff,
            size: 1.4,
            sizeAttenuation: true,
            depthWrite: false,
        }));
        stars.name = STAR_NAME;
        stars.frustumCulled = false;
        scene.add(stars);
    }
    stars.visible = true;
    return stars;
}

const HORIZON_NAME = 'otherland-horizon-shell';

function ensureHorizonShell(scene, env) {
    if (!scene) return null;
    let shell = scene.getObjectByName(HORIZON_NAME);
    if (!env.horizonShell || env.horizonShell === 'none') {
        if (shell) shell.visible = false;
        return shell;
    }
    if (shell) scene.remove(shell);
    const group = new THREE.Group();
    group.name = HORIZON_NAME;
    const fog = new THREE.Color(env.fogColor || env.horizon);
    const count = env.horizonShell === 'city' ? 18 : 8;
    for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2;
        const radius = 220;
        let geometry;
        if (env.horizonShell === 'ocean') geometry = new THREE.BoxGeometry(40, 2, 8);
        else if (env.horizonShell === 'city') geometry = new THREE.BoxGeometry(8, 12 + (i % 5) * 6, 8);
        else if (env.horizonShell === 'isles') geometry = new THREE.ConeGeometry(10, 6, 6);
        else geometry = new THREE.ConeGeometry(18, 22, 5);
        const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: fog, fog: false }));
        mesh.position.set(Math.cos(angle) * radius, env.horizonShell === 'isles' ? 18 : 0, Math.sin(angle) * radius);
        if (env.horizonShell === 'ocean') mesh.position.y = -2;
        group.add(mesh);
    }
    scene.add(group);
    return group;
}

/**
 * Apply environment settings.
 * @param {object} settings
 * @param {object} options Fields: scene, ambientLight, sunLight.
 * @returns {void}
 */
export function applyEnvironmentSettings(settings, {
    scene = viewerState.scene,
    ambientLight = viewerState.ambientLight,
    sunLight = viewerState.sunLight,
} = {}) {
    const env = normalizeEnvironmentSettings(settings);
    const dome = applySkyDome(scene);
    if (dome?.material?.uniforms) {
        dome.material.uniforms.zenith.value.set(env.zenith);
        dome.material.uniforms.horizon.value.set(env.horizon);
        dome.material.uniforms.groundTint.value.set(env.ground);
    }
    if (ambientLight) {
        ambientLight.color.set(env.ambientColor);
        ambientLight.intensity = env.ambientIntensity;
    }
    const hemisphere = ensureHemisphereLight(scene);
    if (hemisphere) {
        hemisphere.color.set(env.hemisphereSky);
        hemisphere.groundColor.set(env.hemisphereGround);
        hemisphere.intensity = env.hemisphereIntensity;
    }
    if (sunLight) {
        sunLight.color.set(env.sunColor);
        sunLight.intensity = env.sunIntensity;
        const dir = sunDirection(env.sunAzimuth, env.sunElevation);
        sunLight.position.set(dir.x * 40, Math.max(2, dir.y * 40), dir.z * 40);
        sunLight.castShadow = Boolean(viewerState.renderer?.shadowMap?.enabled);
    }
    ensureStarfield(scene, env.skyPreset === 'starfield');
    ensureHorizonShell(scene, env);
    if (scene) {
        if (!env.fogEnabled) {
            scene.fog = null;
        } else if (env.fogDensity > 0 && env.fogNear === 0 && env.fogFar === 0) {
            scene.fog = new THREE.FogExp2(env.fogColor, env.fogDensity);
        } else {
            scene.fog = new THREE.Fog(env.fogColor, env.fogNear, Math.max(env.fogFar, env.fogNear + 1));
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

/**
 * Load and apply treehouse environment.
 * @param {*} storage
 * @returns {*}
 */
export function loadAndApplyTreehouseEnvironment(storage) {
    const env = normalizeEnvironmentSettings(loadTreehouseEnvironment(storage));
    return applyEnvironmentSettings(env);
}

/**
 * Persist and apply environment.
 * @param {object} settings
 * @param {*} storage
 * @returns {*}
 */
export function persistAndApplyEnvironment(settings, storage) {
    const env = normalizeEnvironmentSettings(settings);
    saveTreehouseEnvironment(env, storage);
    return applyEnvironmentSettings(env);
}

/**
 * Create open ground.
 * @param {object} options Fields: size, color, world.
 * @returns {void}
 */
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

/**
 * Ensure edit grid.
 * @param {*} scene
 * @param {number} size
 * @returns {*|null}
 * Side effect: Mutates the Three.js or Rapier scene.
 */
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

/**
 * Set edit grid visible.
 * @param {boolean} visible
 * @param {*} scene
 * @returns {*}
 */
export function setEditGridVisible(visible, scene = viewerState.scene) {
    const grid = ensureEditGrid(scene);
    if (grid) grid.visible = Boolean(visible);
    return grid;
}

/**
 * Hide edit grid.
 * @param {*} scene
 * @returns {void}
 */
export function hideEditGrid(scene = viewerState.scene) {
    const grid = scene?.getObjectByName(GRID_NAME);
    if (grid) grid.visible = false;
}
