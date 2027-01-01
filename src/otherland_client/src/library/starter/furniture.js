/** Starter furniture and props with readable silhouettes and world-scale UVs. */
import { STARTER_MATERIALS } from './materials.js';
import {
    cylinderMesh,
    placeBox,
    placeCylinder,
    recenterBottomCenter,
    sphereMesh,
    starterGroup,
} from './mesh.js';

function finish(group) {
    return recenterBottomCenter(group);
}

function addLegs(group, { width, depth, height, inset, material, thickness = 0.08 }) {
    const x = width / 2 - inset;
    const z = depth / 2 - inset;
    const spots = [
        [-x, -z], [x, -z], [-x, z], [x, z],
    ];
    spots.forEach(([lx, lz], index) => {
        placeBox(group, {
            width: thickness,
            height,
            depth: thickness,
            material,
            name: `leg-${index + 1}`,
            x: lx,
            z: lz,
        });
    });
}

export function generateTable() {
    const group = starterGroup('table');
    const wood = STARTER_MATERIALS.wood();
    placeBox(group, {
        width: 1.6, height: 0.08, depth: 0.9, material: wood, name: 'top', y: 0.72,
    });
    addLegs(group, { width: 1.6, depth: 0.9, height: 0.72, inset: 0.1, material: wood });
    return finish(group);
}

export function generateDesk() {
    const group = starterGroup('desk');
    const wood = STARTER_MATERIALS.darkWood();
    placeBox(group, {
        width: 1.4, height: 0.06, depth: 0.7, material: wood, name: 'top', y: 0.74,
    });
    placeBox(group, {
        width: 0.4, height: 0.68, depth: 0.64, material: wood, name: 'drawer', x: 0.46, y: 0.06,
    });
    placeBox(group, {
        width: 0.08, height: 0.74, depth: 0.08, material: wood, name: 'leg-left', x: -0.62, z: 0.27,
    });
    placeBox(group, {
        width: 0.08, height: 0.74, depth: 0.08, material: wood, name: 'leg-left-back', x: -0.62, z: -0.27,
    });
    return finish(group);
}

export function generateChair() {
    const group = starterGroup('chair');
    const wood = STARTER_MATERIALS.wood();
    placeBox(group, {
        width: 0.46, height: 0.06, depth: 0.46, material: wood, name: 'seat', y: 0.44,
    });
    placeBox(group, {
        width: 0.46, height: 0.5, depth: 0.06, material: wood, name: 'back', y: 0.5, z: -0.2,
    });
    addLegs(group, { width: 0.46, depth: 0.46, height: 0.44, inset: 0.05, material: wood, thickness: 0.05 });
    return finish(group);
}

export function generateBench() {
    const group = starterGroup('bench');
    const wood = STARTER_MATERIALS.wood();
    placeBox(group, {
        width: 1.6, height: 0.08, depth: 0.42, material: wood, name: 'seat', y: 0.42,
    });
    placeBox(group, {
        width: 0.08, height: 0.42, depth: 0.38, material: wood, name: 'leg-left', x: -0.7,
    });
    placeBox(group, {
        width: 0.08, height: 0.42, depth: 0.38, material: wood, name: 'leg-right', x: 0.7,
    });
    return finish(group);
}

export function generateSofa() {
    const group = starterGroup('sofa');
    const fabric = STARTER_MATERIALS.sofa();
    const wood = STARTER_MATERIALS.darkWood();
    placeBox(group, {
        width: 2, height: 0.28, depth: 0.9, material: fabric, name: 'seat', y: 0.18,
    });
    placeBox(group, {
        width: 2, height: 0.55, depth: 0.18, material: fabric, name: 'back', y: 0.46, z: -0.36,
    });
    placeBox(group, {
        width: 0.18, height: 0.58, depth: 0.9, material: fabric, name: 'arm-left', x: -0.91, y: 0.18,
    });
    placeBox(group, {
        width: 0.18, height: 0.58, depth: 0.9, material: fabric, name: 'arm-right', x: 0.91, y: 0.18,
    });
    addLegs(group, { width: 1.9, depth: 0.8, height: 0.18, inset: 0.08, material: wood, thickness: 0.07 });
    return finish(group);
}

export function generateBookshelf() {
    const group = starterGroup('bookshelf');
    const wood = STARTER_MATERIALS.darkWood();
    placeBox(group, {
        width: 1, height: 2, depth: 0.08, material: wood, name: 'back', z: -0.16,
    });
    placeBox(group, {
        width: 0.08, height: 2, depth: 0.4, material: wood, name: 'left', x: -0.46,
    });
    placeBox(group, {
        width: 0.08, height: 2, depth: 0.4, material: wood, name: 'right', x: 0.46,
    });
    for (let i = 0; i < 5; i += 1) {
        placeBox(group, {
            width: 0.84, height: 0.05, depth: 0.36, material: wood, name: `shelf-${i + 1}`, y: i * 0.48,
        });
    }
    const books = [
        { x: -0.32, y: 0.05, h: 0.28, c: STARTER_MATERIALS.clay() },
        { x: -0.22, y: 0.05, h: 0.32, c: STARTER_MATERIALS.sofa() },
        { x: -0.12, y: 0.05, h: 0.24, c: STARTER_MATERIALS.moss() },
        { x: -0.02, y: 0.05, h: 0.3, c: STARTER_MATERIALS.rug() },
        { x: 0.1, y: 0.53, h: 0.26, c: STARTER_MATERIALS.clay() },
        { x: 0.2, y: 0.53, h: 0.3, c: STARTER_MATERIALS.sofa() },
        { x: 0.3, y: 0.53, h: 0.22, c: STARTER_MATERIALS.moss() },
        { x: -0.28, y: 1.01, h: 0.28, c: STARTER_MATERIALS.rug() },
        { x: -0.18, y: 1.01, h: 0.32, c: STARTER_MATERIALS.clay() },
        { x: 0.22, y: 1.49, h: 0.26, c: STARTER_MATERIALS.sofa() },
        { x: 0.32, y: 1.49, h: 0.3, c: STARTER_MATERIALS.moss() },
    ];
    books.forEach((book, index) => {
        const mesh = placeBox(group, {
            width: 0.08, height: book.h, depth: 0.22, material: book.c, name: `book-${index + 1}`,
            x: book.x, y: book.y, z: 0.02,
        });
        mesh.userData.preserveMaterial = true;
    });
    return finish(group);
}

export function generatePedestal() {
    const group = starterGroup('pedestal');
    const stone = STARTER_MATERIALS.slab();
    placeBox(group, {
        width: 0.7, height: 0.1, depth: 0.7, material: stone, name: 'base',
    });
    placeBox(group, {
        width: 0.4, height: 0.9, depth: 0.4, material: stone, name: 'shaft', y: 0.1,
    });
    placeBox(group, {
        width: 0.6, height: 0.08, depth: 0.6, material: stone, name: 'cap', y: 1,
    });
    return finish(group);
}

const ART_PALETTES = {
    dawn: [0xe07a5f, 0xf2cc8f, 0x3d5a80, 0x81b29a],
    grove: [0x2d6a4f, 0x95d5b2, 0x1b4332, 0xd8f3dc],
    tide: [0x1d3557, 0x457b9d, 0xa8dadc, 0xf1faee],
    ember: [0x9b2226, 0xee9b00, 0xca6702, 0x005f73],
    violet: [0x5a189a, 0x9d4edd, 0xffc6ff, 0x240046],
    slate: [0x264653, 0x2a9d8f, 0xe9c46a, 0xe76f51],
};

function artMaterial(color, name) {
    return starterArtMaterial(color, name);
}

function starterArtMaterial(color, name) {
    const material = STARTER_MATERIALS.canvas().clone();
    material.color.setHex(color);
    material.name = name;
    return material;
}

export function generatePictureFrame(palette = 'dawn') {
    const group = starterGroup('picture-frame');
    const wood = STARTER_MATERIALS.darkWood();
    const canvas = STARTER_MATERIALS.canvas();
    const colors = ART_PALETTES[palette] || ART_PALETTES.dawn;
    placeBox(group, {
        width: 1.2, height: 0.08, depth: 0.06, material: wood, name: 'bottom-rail',
    });
    placeBox(group, {
        width: 1.2, height: 0.08, depth: 0.06, material: wood, name: 'top-rail', y: 0.82,
    });
    placeBox(group, {
        width: 0.08, height: 0.74, depth: 0.06, material: wood, name: 'left-rail', x: -0.56, y: 0.08,
    });
    placeBox(group, {
        width: 0.08, height: 0.74, depth: 0.06, material: wood, name: 'right-rail', x: 0.56, y: 0.08,
    });
    const face = placeBox(group, {
        width: 1.04, height: 0.74, depth: 0.02, material: canvas, name: 'canvas', y: 0.08, z: 0.01,
    });
    face.userData.imageCanvas = true;
    face.userData.preserveMaterial = true;
    const bands = [
        { y: 0.12, h: 0.22, c: colors[0] },
        { y: 0.34, h: 0.2, c: colors[1] },
        { y: 0.54, h: 0.22, c: colors[2] },
    ];
    bands.forEach((band, index) => {
        const art = placeBox(group, {
            width: 0.92,
            height: band.h,
            depth: 0.012,
            material: artMaterial(band.c, `art-${index + 1}`),
            name: `art-${index + 1}`,
            y: band.y,
            z: 0.024,
        });
        art.userData.preserveMaterial = true;
    });
    const accent = placeBox(group, {
        width: 0.28,
        height: 0.28,
        depth: 0.014,
        material: artMaterial(colors[3], 'art-accent'),
        name: 'art-accent',
        x: 0.22,
        y: 0.38,
        z: 0.03,
    });
    accent.userData.preserveMaterial = true;
    return finish(group);
}

export function generateRug() {
    const group = starterGroup('rug');
    placeBox(group, {
        width: 2.5, height: 0.03, depth: 1.6, material: STARTER_MATERIALS.rug(), name: 'rug',
    });
    return finish(group);
}

export function generateLargeRug() {
    const group = starterGroup('large-rug');
    placeBox(group, {
        width: 3.4, height: 0.03, depth: 2.4, material: STARTER_MATERIALS.rug(), name: 'rug',
    });
    placeBox(group, {
        width: 3.1, height: 0.01, depth: 2.1, material: STARTER_MATERIALS.fabric(), name: 'rug-border', y: 0.03,
    });
    return finish(group);
}

export function generateWallSwitch() {
    const group = starterGroup('wall-switch');
    placeBox(group, {
        width: 0.12, height: 0.18, depth: 0.03, material: STARTER_MATERIALS.metal(), name: 'plate',
    });
    const toggle = placeBox(group, {
        width: 0.035, height: 0.07, depth: 0.025, material: STARTER_MATERIALS.brass(), name: 'toggle', y: 0.055, z: 0.024,
    });
    toggle.userData.preserveMaterial = true;
    return finish(group);
}

export function generateLampPost() {
    const group = starterGroup('lamp-post');
    placeCylinder(group, {
        radius: 0.18, height: 0.08, material: STARTER_MATERIALS.metal(), name: 'base',
    });
    placeCylinder(group, {
        radius: 0.05, height: 2.1, material: STARTER_MATERIALS.metal(), name: 'pole', y: 0.08,
    });
    const orb = sphereMesh(0.16, STARTER_MATERIALS.glow(), 'orb', 16);
    orb.position.y = 2.34;
    orb.userData.preserveMaterial = true;
    group.add(orb);
    return finish(group);
}

export function generateLantern() {
    const group = starterGroup('lantern');
    placeCylinder(group, {
        radius: 0.12, height: 0.06, material: STARTER_MATERIALS.metal(), name: 'base',
    });
    placeCylinder(group, {
        radius: 0.035, height: 1.35, material: STARTER_MATERIALS.metal(), name: 'pole', y: 0.06,
    });
    placeBox(group, {
        width: 0.28, height: 0.08, depth: 0.28, material: STARTER_MATERIALS.darkWood(), name: 'cap', y: 1.62,
    });
    const glow = sphereMesh(0.12, STARTER_MATERIALS.glow(), 'orb', 12);
    glow.position.y = 1.5;
    glow.userData.preserveMaterial = true;
    group.add(glow);
    return finish(group);
}

export function generateSculpture(kind = 'stack') {
    const group = starterGroup('sculpture');
    const stone = STARTER_MATERIALS.slab();
    const accent = STARTER_MATERIALS.clay();
    if (kind === 'orb') {
        placeCylinder(group, {
            radius: 0.16, height: 0.08, material: stone, name: 'plinth',
        });
        const orb = sphereMesh(0.22, accent, 'art-orb', 14);
        orb.position.y = 0.3;
        orb.userData.preserveMaterial = true;
        group.add(orb);
    } else if (kind === 'twist') {
        placeBox(group, {
            width: 0.28, height: 0.18, depth: 0.28, material: stone, name: 'base',
        });
        const shaft = placeBox(group, {
            width: 0.16, height: 0.55, depth: 0.16, material: accent, name: 'art-shaft', y: 0.18,
        });
        shaft.rotation.y = Math.PI / 5;
        shaft.userData.preserveMaterial = true;
        placeBox(group, {
            width: 0.34, height: 0.1, depth: 0.18, material: stone, name: 'art-cap', y: 0.73,
        });
    } else if (kind === 'arch') {
        placeBox(group, {
            width: 0.12, height: 0.55, depth: 0.12, material: stone, name: 'left', x: -0.16,
        });
        placeBox(group, {
            width: 0.12, height: 0.55, depth: 0.12, material: stone, name: 'right', x: 0.16,
        });
        placeBox(group, {
            width: 0.44, height: 0.1, depth: 0.14, material: accent, name: 'art-lintel', y: 0.55,
        });
    } else {
        placeBox(group, {
            width: 0.36, height: 0.12, depth: 0.36, material: stone, name: 'base',
        });
        placeBox(group, {
            width: 0.26, height: 0.22, depth: 0.26, material: accent, name: 'art-mid', y: 0.12,
        });
        const top = sphereMesh(0.14, STARTER_MATERIALS.sofa(), 'art-top', 12);
        top.position.y = 0.48;
        top.userData.preserveMaterial = true;
        group.add(top);
    }
    return finish(group);
}

export function generateConsole() {
    const group = starterGroup('console');
    const metal = STARTER_MATERIALS.metal();
    placeBox(group, {
        width: 0.72, height: 0.06, depth: 0.18, material: metal, name: 'base',
    });
    placeBox(group, {
        width: 0.08, height: 0.28, depth: 0.08, material: metal, name: 'stand', y: 0.06,
    });
    const screen = placeBox(group, {
        width: 0.78, height: 0.46, depth: 0.04, material: STARTER_MATERIALS.glow(), name: 'holo-screen', y: 0.34,
    });
    screen.userData.preserveMaterial = true;
    const bezel = placeBox(group, {
        width: 0.84, height: 0.52, depth: 0.03, material: metal, name: 'frame', y: 0.31, z: -0.02,
    });
    bezel.userData.preserveMaterial = true;
    return finish(group);
}

export function generateCrate() {
    const group = starterGroup('crate');
    const wood = STARTER_MATERIALS.plastic();
    placeBox(group, {
        width: 0.8, height: 0.8, depth: 0.8, material: wood, name: 'crate',
    });
    placeBox(group, {
        width: 0.84, height: 0.06, depth: 0.84, material: STARTER_MATERIALS.darkWood(), name: 'band', y: 0.37,
    });
    return finish(group);
}

export function generatePottedPlant() {
    const group = starterGroup('potted-plant');
    placeCylinder(group, {
        radiusTop: 0.18,
        radiusBottom: 0.14,
        height: 0.28,
        material: STARTER_MATERIALS.clay(),
        name: 'pot',
        segments: 12,
    });
    const stem = cylinderMesh(0.025, 0.03, 0.35, STARTER_MATERIALS.bark(), 'stem', 8);
    stem.position.y = 0.45;
    group.add(stem);
    const leaves = [
        [0, 0.72, 0, 0.22],
        [0.12, 0.62, 0.06, 0.16],
        [-0.1, 0.64, -0.08, 0.15],
        [0.04, 0.58, -0.12, 0.14],
    ];
    leaves.forEach(([x, y, z, r], index) => {
        const leaf = sphereMesh(r, STARTER_MATERIALS.leaf(), `leaf-${index + 1}`, 10);
        leaf.position.set(x, y, z);
        group.add(leaf);
    });
    return finish(group);
}
