/** Stylized low-poly nature props. Vertex offsets stay deterministic. */
import * as THREE from 'three';
import { STARTER_MATERIALS } from './materials.js';
import {
    coneMesh,
    cylinderMesh,
    finishGeometry,
    recenterBottomCenter,
    sphereMesh,
    starterGroup,
    starterMesh,
} from './mesh.js';

function finish(group) {
    return recenterBottomCenter(group);
}

function hashOffset(index, salt) {
    const n = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
    return n - Math.floor(n);
}

function displaceRock(geometry, amount) {
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 1) {
        const x = position.getX(i);
        const y = position.getY(i);
        const z = position.getZ(i);
        const dx = (hashOffset(i, 1) - 0.5) * amount;
        const dy = (hashOffset(i, 2) - 0.5) * amount * 0.6;
        const dz = (hashOffset(i, 3) - 0.5) * amount;
        position.setXYZ(i, x + dx, y + dy, z + dz);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    return finishGeometry(geometry);
}

export function generateTree() {
    const group = starterGroup('tree');
    const trunk = cylinderMesh(0.12, 0.18, 1.6, STARTER_MATERIALS.bark(), 'trunk', 8);
    trunk.position.y = 0.8;
    group.add(trunk);
    const canopy = [
        { y: 1.7, r: 0.95, h: 1.1 },
        { y: 2.35, r: 0.72, h: 0.95 },
        { y: 2.95, r: 0.48, h: 0.8 },
    ];
    canopy.forEach((layer, index) => {
        const cone = coneMesh(layer.r, layer.h, STARTER_MATERIALS.leaf(), `canopy-${index + 1}`, 8);
        cone.position.y = layer.y;
        group.add(cone);
    });
    return finish(group);
}

export function generateBoulder() {
    const group = starterGroup('boulder');
    const geometry = displaceRock(new THREE.IcosahedronGeometry(0.55, 0), 0.12);
    const mesh = starterMesh(geometry, STARTER_MATERIALS.stone(), 'rock');
    mesh.position.y = 0.5;
    group.add(mesh);
    return finish(group);
}

export function generateBush() {
    const group = starterGroup('bush');
    const clumps = [
        [0, 0.38, 0, 0.4],
        [0.28, 0.32, 0.1, 0.3],
        [-0.26, 0.3, -0.08, 0.28],
        [0.06, 0.34, -0.26, 0.26],
        [-0.08, 0.36, 0.24, 0.27],
    ];
    clumps.forEach(([x, y, z, r], index) => {
        const leaf = sphereMesh(r, index % 2 ? STARTER_MATERIALS.moss() : STARTER_MATERIALS.leaf(), `clump-${index + 1}`, 8);
        leaf.position.set(x, y, z);
        group.add(leaf);
    });
    return finish(group);
}
