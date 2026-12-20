/**
 * Default world look: sky dome gradient and open fallback ground.
 * No enclosing cube or grid walls.
 */
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { viewerState } from './sceneContext.js';

const SKY_NAME = 'otherland-sky-dome';
const GRID_NAME = 'otherland-edit-grid';

export function applySkyDome(scene = viewerState.scene) {
    if (!scene) return null;
    const existing = scene.getObjectByName(SKY_NAME);
    if (existing) return existing;

    const material = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
            zenith: { value: new THREE.Color(0x3d8ec9) },
            horizon: { value: new THREE.Color(0xc5e4f3) },
            groundTint: { value: new THREE.Color(0x8ea37a) },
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
    const dome = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 20), material);
    dome.name = SKY_NAME;
    dome.frustumCulled = false;
    dome.renderOrder = -1;
    scene.add(dome);
    scene.background = null;
    return dome;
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
