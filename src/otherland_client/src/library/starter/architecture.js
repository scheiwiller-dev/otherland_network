/**
 * Floors, stairs, walls, openings, roofs, and ceilings.
 * Openings are real gaps so trimesh colliders stay walkable.
 */
import { STARTER_MATERIALS } from './materials.js';
import {
    placeBox,
    placeCylinder,
    recenterBottomCenter,
    starterGroup,
    torusMesh,
    wedgeMesh,
} from './mesh.js';

function finish(group) {
    return recenterBottomCenter(group);
}

/** Straight Stairs: 12 equal risers totaling 3 m. */
export const STRAIGHT_STAIRS_STEP_COUNT = 12;
export const STRAIGHT_STAIRS_TOTAL_RISE = 3;
export const STRAIGHT_STAIRS_TOTAL_RUN = 4;
export const STRAIGHT_STAIRS_RISER = STRAIGHT_STAIRS_TOTAL_RISE / STRAIGHT_STAIRS_STEP_COUNT;
export const STRAIGHT_STAIRS_TREAD = STRAIGHT_STAIRS_TOTAL_RUN / STRAIGHT_STAIRS_STEP_COUNT;

/** Walkable Ramp: 1 m rise over 4 m run (~14°). */
export const WALKABLE_RAMP_RISE = 1;
export const WALKABLE_RAMP_RUN = 4;

/** Low-rise stairs sized for 0.5 m platforms. */
export const LOW_RISE_STAIRS_STEP_COUNT = 5;
export const LOW_RISE_STAIRS_TOTAL_RISE = 0.5;
export const LOW_RISE_STAIRS_TOTAL_RUN = 1.6;
export const LOW_RISE_STAIRS_RISER = LOW_RISE_STAIRS_TOTAL_RISE / LOW_RISE_STAIRS_STEP_COUNT;
export const LOW_RISE_STAIRS_TREAD = LOW_RISE_STAIRS_TOTAL_RUN / LOW_RISE_STAIRS_STEP_COUNT;

/** Low-rise ramp: 0.5 m rise over 2 m run. */
export const LOW_RISE_RAMP_RISE = 0.5;
export const LOW_RISE_RAMP_RUN = 2;

export function generateFloorTile() {
    const group = starterGroup('floor-tile');
    placeBox(group, {
        width: 4, height: 0.1, depth: 4, material: STARTER_MATERIALS.floor(), name: 'deck',
    });
    return finish(group);
}

export function generateFloorSlab() {
    const group = starterGroup('floor-slab');
    placeBox(group, {
        width: 8, height: 0.15, depth: 8, material: STARTER_MATERIALS.slab(), name: 'slab',
    });
    return finish(group);
}

export function generateRaisedPlatform() {
    const group = starterGroup('raised-platform');
    placeBox(group, {
        width: 4, height: 0.5, depth: 4, material: STARTER_MATERIALS.slab(), name: 'platform',
    });
    return finish(group);
}

export function generateWalkableRamp() {
    const group = starterGroup('walkable-ramp');
    const ramp = wedgeMesh(2, WALKABLE_RAMP_RISE, WALKABLE_RAMP_RUN, STARTER_MATERIALS.floor(), 'ramp');
    group.add(ramp);
    return finish(group);
}

function addStairSteps(group, {
    steps,
    rise,
    run,
    totalRun,
    width = 2,
    material,
}) {
    for (let i = 0; i < steps; i += 1) {
        placeBox(group, {
            width,
            height: rise,
            depth: run,
            material,
            name: `step-${i + 1}`,
            y: i * rise,
            z: -totalRun / 2 + run / 2 + i * run,
        });
    }
}

export function generateStraightStairs() {
    const group = starterGroup('straight-stairs');
    addStairSteps(group, {
        steps: STRAIGHT_STAIRS_STEP_COUNT,
        rise: STRAIGHT_STAIRS_RISER,
        run: STRAIGHT_STAIRS_TREAD,
        totalRun: STRAIGHT_STAIRS_TOTAL_RUN,
        material: STARTER_MATERIALS.floor(),
    });
    return finish(group);
}

export function generateLowRiseStairs() {
    const group = starterGroup('low-rise-stairs');
    addStairSteps(group, {
        steps: LOW_RISE_STAIRS_STEP_COUNT,
        rise: LOW_RISE_STAIRS_RISER,
        run: LOW_RISE_STAIRS_TREAD,
        totalRun: LOW_RISE_STAIRS_TOTAL_RUN,
        material: STARTER_MATERIALS.floor(),
    });
    return finish(group);
}

export function generateLowRiseRamp() {
    const group = starterGroup('low-rise-ramp');
    const ramp = wedgeMesh(2, LOW_RISE_RAMP_RISE, LOW_RISE_RAMP_RUN, STARTER_MATERIALS.floor(), 'ramp');
    group.add(ramp);
    return finish(group);
}

export function generateSolidWall() {
    const group = starterGroup('solid-wall');
    placeBox(group, {
        width: 4, height: 3, depth: 0.25, material: STARTER_MATERIALS.wall(), name: 'wall',
    });
    return finish(group);
}

export function generateHalfWall() {
    const group = starterGroup('half-wall');
    placeBox(group, {
        width: 4, height: 1.2, depth: 0.25, material: STARTER_MATERIALS.wall(), name: 'partition',
    });
    return finish(group);
}

export function generateWallDoorway() {
    const group = starterGroup('wall-doorway');
    const wall = STARTER_MATERIALS.wall();
    const trim = STARTER_MATERIALS.trim();
    const openingW = 1.2;
    const openingH = 2.2;
    const jamb = (4 - openingW) / 2;
    placeBox(group, {
        width: jamb, height: 3, depth: 0.25, material: wall, name: 'left-jamb', x: -(openingW + jamb) / 2,
    });
    placeBox(group, {
        width: jamb, height: 3, depth: 0.25, material: wall, name: 'right-jamb', x: (openingW + jamb) / 2,
    });
    placeBox(group, {
        width: openingW, height: 3 - openingH, depth: 0.25, material: wall, name: 'header', y: openingH,
    });
    const leftTrim = placeBox(group, {
        width: 0.08, height: openingH, depth: 0.28, material: trim, name: 'left-trim', x: -openingW / 2,
    });
    const rightTrim = placeBox(group, {
        width: 0.08, height: openingH, depth: 0.28, material: trim, name: 'right-trim', x: openingW / 2,
    });
    const headTrim = placeBox(group, {
        width: openingW + 0.16, height: 0.08, depth: 0.28, material: trim, name: 'head-trim', y: openingH,
    });
    leftTrim.userData.preserveMaterial = true;
    rightTrim.userData.preserveMaterial = true;
    headTrim.userData.preserveMaterial = true;
    const doorW = openingW - 0.12;
    const doorH = openingH - 0.08;
    const hingeX = -openingW / 2 + 0.04;
    const swing = Math.PI * 0.46;
    const door = placeBox(group, {
        width: doorW,
        height: doorH,
        depth: 0.05,
        material: STARTER_MATERIALS.wood(),
        name: 'door-panel',
        x: hingeX + (doorW / 2) * Math.cos(swing),
        z: 0.14 + (doorW / 2) * Math.sin(swing),
    });
    door.rotation.y = swing;
    door.userData.skipCollider = true;
    door.userData.preserveMaterial = true;
    const handle = placeBox(group, {
        width: 0.04,
        height: 0.12,
        depth: 0.08,
        material: STARTER_MATERIALS.brass(),
        name: 'handle',
        x: hingeX + (doorW - 0.12) * Math.cos(swing),
        y: 1.0,
        z: 0.18 + (doorW - 0.12) * Math.sin(swing),
    });
    handle.rotation.y = swing;
    handle.userData.skipCollider = true;
    handle.userData.preserveMaterial = true;
    return finish(group);
}

export function generateWallWindow() {
    const group = starterGroup('wall-window');
    const wall = STARTER_MATERIALS.wall();
    const trim = STARTER_MATERIALS.trim();
    const glass = STARTER_MATERIALS.glass();
    const openingW = 1.6;
    const openingH = 1.2;
    const sillY = 0.9;
    const side = (4 - openingW) / 2;
    placeBox(group, {
        width: side, height: 3, depth: 0.25, material: wall, name: 'left-wall', x: -(openingW + side) / 2,
    });
    placeBox(group, {
        width: side, height: 3, depth: 0.25, material: wall, name: 'right-wall', x: (openingW + side) / 2,
    });
    placeBox(group, {
        width: openingW, height: sillY, depth: 0.25, material: wall, name: 'sill-wall',
    });
    placeBox(group, {
        width: openingW, height: 3 - (sillY + openingH), depth: 0.25, material: wall, name: 'header-wall',
        y: sillY + openingH,
    });
    const sill = placeBox(group, {
        width: openingW + 0.12, height: 0.08, depth: 0.3, material: trim, name: 'sill', y: sillY - 0.04,
    });
    const head = placeBox(group, {
        width: openingW + 0.12, height: 0.08, depth: 0.3, material: trim, name: 'head', y: sillY + openingH - 0.04,
    });
    const leftFrame = placeBox(group, {
        width: 0.08, height: openingH, depth: 0.3, material: trim, name: 'left-frame', x: -openingW / 2, y: sillY,
    });
    const rightFrame = placeBox(group, {
        width: 0.08, height: openingH, depth: 0.3, material: trim, name: 'right-frame', x: openingW / 2, y: sillY,
    });
    sill.userData.preserveMaterial = true;
    head.userData.preserveMaterial = true;
    leftFrame.userData.preserveMaterial = true;
    rightFrame.userData.preserveMaterial = true;
    const pane = placeBox(group, {
        width: openingW - 0.08, height: openingH - 0.08, depth: 0.04, material: glass, name: 'glass',
        y: sillY + 0.04,
    });
    pane.userData.preserveMaterial = true;
    return finish(group);
}

export function generateGlassWall() {
    const group = starterGroup('glass-wall');
    placeBox(group, {
        width: 4, height: 3, depth: 0.1, material: STARTER_MATERIALS.glass(), name: 'glass',
    });
    placeBox(group, {
        width: 4, height: 0.08, depth: 0.12, material: STARTER_MATERIALS.metal(), name: 'base-rail',
    });
    placeBox(group, {
        width: 4, height: 0.08, depth: 0.12, material: STARTER_MATERIALS.metal(), name: 'top-rail', y: 2.92,
    });
    return finish(group);
}

export function generateCornerPillar() {
    const group = starterGroup('corner-pillar');
    placeBox(group, {
        width: 0.4, height: 3, depth: 0.4, material: STARTER_MATERIALS.slab(), name: 'column',
    });
    return finish(group);
}

export function generateArchway() {
    const group = starterGroup('archway');
    const stone = STARTER_MATERIALS.slab();
    const postW = 0.4;
    const inner = 3.2;
    placeBox(group, {
        width: postW, height: 2.2, depth: 0.4, material: stone, name: 'left-post', x: -(inner + postW) / 2,
    });
    placeBox(group, {
        width: postW, height: 2.2, depth: 0.4, material: stone, name: 'right-post', x: (inner + postW) / 2,
    });
    const arch = torusMesh(inner / 2, 0.16, stone, 'arch', Math.PI);
    arch.scale.set(1, 0.48, 1);
    arch.position.set(0, 2.2, 0);
    group.add(arch);
    placeBox(group, {
        width: 4, height: 0.12, depth: 0.4, material: stone, name: 'lintel', y: 3.04,
    });
    return finish(group);
}

export function generateRailing() {
    const group = starterGroup('railing');
    const metal = STARTER_MATERIALS.metal();
    placeBox(group, {
        width: 4, height: 0.08, depth: 0.08, material: metal, name: 'handrail', y: 0.92,
    });
    placeBox(group, {
        width: 4, height: 0.06, depth: 0.06, material: metal, name: 'midrail', y: 0.48,
    });
    for (let i = 0; i < 5; i += 1) {
        placeCylinder(group, {
            radius: 0.035,
            height: 1,
            material: metal,
            name: `baluster-${i + 1}`,
            x: -2 + i,
        });
    }
    return finish(group);
}

export function generateCeilingSlab() {
    const group = starterGroup('ceiling-slab');
    placeBox(group, {
        width: 4, height: 0.2, depth: 4, material: STARTER_MATERIALS.wall(), name: 'ceiling',
    });
    return finish(group);
}

export function generateSlopedRoof() {
    const group = starterGroup('sloped-roof');
    const roof = wedgeMesh(4, 1.5, 4, STARTER_MATERIALS.roof(), 'roof');
    group.add(roof);
    return finish(group);
}

export function generateOverheadBeam() {
    const group = starterGroup('overhead-beam');
    placeBox(group, {
        width: 4, height: 0.25, depth: 0.25, material: STARTER_MATERIALS.darkWood(), name: 'beam',
    });
    return finish(group);
}

export function generateCeilingLight() {
    const group = starterGroup('ceiling-light');
    placeCylinder(group, {
        radius: 0.22, height: 0.06, material: STARTER_MATERIALS.metal(), name: 'housing',
    });
    const glow = placeCylinder(group, {
        radius: 0.16, height: 0.04, material: STARTER_MATERIALS.glow(), name: 'glow', y: 0.02,
    });
    glow.userData.preserveMaterial = true;
    return finish(group);
}

export function generateSkylightPanel() {
    const group = starterGroup('skylight-panel');
    placeBox(group, {
        width: 4, height: 0.12, depth: 4, material: STARTER_MATERIALS.metal(), name: 'frame',
    });
    const pane = placeBox(group, {
        width: 3.4, height: 0.04, depth: 3.4, material: STARTER_MATERIALS.glass(), name: 'glass', y: 0.08,
    });
    pane.userData.preserveMaterial = true;
    return finish(group);
}
