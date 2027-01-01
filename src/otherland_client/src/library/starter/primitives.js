/** Snap-friendly starter primitives, all bottom-centered. */
import { STARTER_MATERIALS } from './materials.js';
import {
    coneMesh,
    cylinderMesh,
    placeBox,
    recenterBottomCenter,
    sphereMesh,
    starterGroup,
    torusMesh,
    wedgeMesh,
} from './mesh.js';

function finish(group) {
    return recenterBottomCenter(group);
}

export function generateCube() {
    const group = starterGroup('cube');
    placeBox(group, {
        width: 1, height: 1, depth: 1, material: STARTER_MATERIALS.slab(), name: 'cube',
    });
    return finish(group);
}

export function generatePlank() {
    const group = starterGroup('plank');
    placeBox(group, {
        width: 2, height: 0.2, depth: 0.5, material: STARTER_MATERIALS.wood(), name: 'plank',
    });
    return finish(group);
}

export function generateCylinder() {
    const group = starterGroup('cylinder');
    const mesh = cylinderMesh(0.5, 0.5, 1, STARTER_MATERIALS.metal(), 'cylinder', 20);
    mesh.position.y = 0.5;
    group.add(mesh);
    return finish(group);
}

export function generateSphere() {
    const group = starterGroup('sphere');
    const mesh = sphereMesh(0.5, STARTER_MATERIALS.clay(), 'sphere', 20);
    mesh.position.y = 0.5;
    group.add(mesh);
    return finish(group);
}

export function generateCone() {
    const group = starterGroup('cone');
    const mesh = coneMesh(0.5, 1, STARTER_MATERIALS.clay(), 'cone', 16);
    mesh.position.y = 0.5;
    group.add(mesh);
    return finish(group);
}

export function generateTorus() {
    const group = starterGroup('torus');
    const mesh = torusMesh(0.4, 0.1, STARTER_MATERIALS.brass(), 'torus');
    mesh.rotation.x = Math.PI / 2;
    mesh.position.y = 0.1;
    group.add(mesh);
    return finish(group);
}

export function generateWedge() {
    const group = starterGroup('wedge');
    group.add(wedgeMesh(1, 1, 1, STARTER_MATERIALS.wood(), 'wedge'));
    return finish(group);
}
