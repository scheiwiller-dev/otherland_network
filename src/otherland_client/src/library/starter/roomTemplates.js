/**
 * One-click starter room templates.
 * Each piece reuses a Starter Kit catalogue id plus a PR2 procedural material
 * preset, so placement stays on the existing GLB hash-deduped pipeline.
 */
import { getStarterItem } from './catalog.js';
import { isProceduralPreset } from '../../materials/proceduralTextures.js';
import { configFromPreset } from '../../materials/materialConfig.js';
import { LIGHT_FIXTURES } from '../../lights/definition.js';

export const ROOM_TEMPLATE_IDS = [
    'cozy-room',
    'gallery-hall',
    'courtyard-pavilion',
    'sci-fi-deck',
];

const HALF_PI = Math.PI / 2;
const PI = Math.PI;
const SLAB_HEIGHT = 0.15;
const TILE_HEIGHT = 0.1;
const PLATFORM_HEIGHT = 0.5;

const TRIMESH_IDS = new Set([
    'walkable-ramp',
    'straight-stairs',
    'low-rise-stairs',
    'low-rise-ramp',
    'wall-doorway-4x3',
    'wall-window-4x3',
    'archway-4x3',
    'railing-4x1',
    'sloped-roof-4x4',
    'nature-tree',
    'nature-boulder',
    'nature-bush',
]);

const STAIR_IDS = new Set(['straight-stairs', 'low-rise-stairs']);
const RAMP_IDS = new Set(['walkable-ramp', 'low-rise-ramp']);
const PICTURE_IDS = new Set([
    'furniture-picture-frame',
    'furniture-picture-grove',
    'furniture-picture-tide',
    'furniture-picture-ember',
    'furniture-picture-violet',
    'furniture-picture-slate',
]);

function piece(starterId, x, y, z, {
    rotY = 0,
    rotX = 0,
    rotZ = 0,
    scale = [1, 1, 1],
    material = null,
    role = 'prop',
    pieceKey = '',
    label = '',
    targetPieceKey = '',
} = {}) {
    return {
        starterId,
        position: [x, y, z],
        rotation: [rotX, rotY, rotZ],
        scale: [...scale],
        material,
        role,
        pieceKey,
        label,
        targetPieceKey,
    };
}

function wall(starterId, x, y, z, rotY, material) {
    return piece(starterId, x, y, z, { rotY, material, role: 'wall' });
}

function floor(starterId, x, y, z, material) {
    return piece(starterId, x, y, z, { material, role: 'floor' });
}

function light(fixture, x, y, z, extras = {}) {
    return {
        fixture,
        position: [x, y, z],
        rotation: extras.rotation || [fixture === 'spotlight' ? -Math.PI / 2 : 0, 0, 0],
        color: extras.color,
        intensity: extras.intensity,
        distance: extras.distance,
        castShadow: Boolean(extras.castShadow),
    };
}

function cozyRoomPieces() {
    const brick = 'brick';
    const plaster = 'sand';
    const wood = 'wood';
    const y = SLAB_HEIGHT;
    const pieces = [
        floor('floor-slab-8x8', 0, 0, 0, wood),
        piece('wall-doorway-4x3', -2, y, -4, { material: brick, role: 'wall', pieceKey: 'entry-door', label: 'Entry Door' }),
        wall('solid-wall-4x3', 2, y, -4, 0, brick),
        wall('solid-wall-4x3', -2, y, 4, 0, plaster),
        wall('wall-window-4x3', 2, y, 4, 0, plaster),
        wall('solid-wall-4x3', -4, y, -2, HALF_PI, brick),
        wall('solid-wall-4x3', -4, y, 2, HALF_PI, brick),
        wall('solid-wall-4x3', 4, y, -2, HALF_PI, plaster),
        wall('solid-wall-4x3', 4, y, 2, HALF_PI, plaster),
        piece('ceiling-slab-4x4', -2, 3 + y, -2, { material: plaster, role: 'ceiling' }),
        piece('ceiling-slab-4x4', 2, 3 + y, -2, { material: plaster, role: 'ceiling' }),
        piece('ceiling-slab-4x4', -2, 3 + y, 2, { material: plaster, role: 'ceiling' }),
        piece('ceiling-slab-4x4', 2, 3 + y, 2, { material: plaster, role: 'ceiling' }),
        piece('ceiling-light', 0, 3.02 + y, 0, { role: 'light', pieceKey: 'ceiling-light', label: 'Ceiling Light' }),
        piece('furniture-rug-large', 0.05, y, 0.35, { material: 'carpet', role: 'furniture' }),
        piece('furniture-sofa', 0, y, 2.35, { rotY: PI, material: 'carpet', role: 'furniture', label: 'Living Sofa' }),
        piece('furniture-table', 0, y, 0.15, { material: wood, role: 'furniture' }),
        piece('furniture-chair', -1.15, y, 0.15, { rotY: HALF_PI, material: wood, role: 'furniture', label: 'Reading Chair' }),
        piece('furniture-chair', 1.15, y, 0.15, { rotY: -HALF_PI, material: wood, role: 'furniture', label: 'Side Chair' }),
        piece('furniture-lamp-post', -3.15, y, -3.15, { material: 'brushed-metal', role: 'furniture', pieceKey: 'floor-lamp', label: 'Floor Lamp' }),
        piece('furniture-potted-plant', 3.15, y, -3.15, { role: 'furniture' }),
        piece('furniture-picture-frame', -3.82, 1.55, 0, { rotY: HALF_PI, material: wood, role: 'art', label: 'Room Plaque' }),
        piece('furniture-bookshelf', 3.55, y, 2.4, { rotY: -HALF_PI, material: wood, role: 'furniture' }),
        piece('furniture-wall-switch', -1.12, y + 1.08, -3.82, { material: 'brushed-metal', role: 'prop', pieceKey: 'wall-switch', label: 'Wall Light Switch', targetPieceKey: 'floor-lamp' }),
    ];
    return pieces;
}

function galleryHallPieces() {
    const marble = 'stone-tile';
    const wallTone = 'sand';
    const stone = 'stone-tile';
    const y = SLAB_HEIGHT;
    const pieces = [
        floor('floor-slab-8x8', -4, 0, 0, marble),
        floor('floor-slab-8x8', 4, 0, 0, marble),
        piece('wall-doorway-4x3', -6, y, -4, { material: wallTone, role: 'wall', pieceKey: 'entry-door', label: 'Entry Door' }),
        wall('solid-wall-4x3', -2, y, -4, 0, wallTone),
        wall('solid-wall-4x3', 2, y, -4, 0, wallTone),
        wall('solid-wall-4x3', 6, y, -4, 0, wallTone),
        wall('archway-4x3', -6, y, 4, 0, stone),
        wall('wall-window-4x3', -2, y, 4, 0, wallTone),
        wall('wall-window-4x3', 2, y, 4, 0, wallTone),
        wall('solid-wall-4x3', 6, y, 4, 0, wallTone),
        wall('solid-wall-4x3', -8, y, -2, HALF_PI, wallTone),
        wall('solid-wall-4x3', -8, y, 2, HALF_PI, wallTone),
        wall('solid-wall-4x3', 8, y, -2, HALF_PI, wallTone),
        wall('solid-wall-4x3', 8, y, 2, HALF_PI, wallTone),
        piece('corner-pillar', -6, y, -2, { material: marble, role: 'structure' }),
        piece('corner-pillar', -6, y, 2, { material: marble, role: 'structure' }),
        piece('corner-pillar', 6, y, -2, { material: marble, role: 'structure' }),
        piece('corner-pillar', 6, y, 2, { material: marble, role: 'structure' }),
        piece('archway-4x3', 0, y, 0, { rotY: HALF_PI, material: stone, role: 'structure' }),
        piece('furniture-pedestal', -4.5, y, -1.6, { material: marble, role: 'furniture' }),
        piece('furniture-pedestal', -4.5, y, 1.6, { material: marble, role: 'furniture' }),
        piece('furniture-pedestal', 4.5, y, -1.6, { material: marble, role: 'furniture' }),
        piece('furniture-pedestal', 4.5, y, 1.6, { material: marble, role: 'furniture' }),
        piece('furniture-sculpture-stack', -4.5, y + 1.08, -1.6, { role: 'art' }),
        piece('furniture-sculpture-orb', -4.5, y + 1.08, 1.6, { role: 'art' }),
        piece('furniture-sculpture-twist', 4.5, y + 1.08, -1.6, { role: 'art' }),
        piece('furniture-sculpture-arch', 4.5, y + 1.08, 1.6, { role: 'art' }),
        piece('furniture-picture-frame', -7.82, 1.55, -2, { rotY: HALF_PI, material: 'wood', role: 'art', label: 'Gallery Plaque' }),
        piece('furniture-picture-grove', -7.82, 1.55, 2, { rotY: HALF_PI, material: 'wood', role: 'art', label: 'Gallery Plaque' }),
        piece('furniture-picture-tide', 7.82, 1.55, -2, { rotY: -HALF_PI, material: 'wood', role: 'art', label: 'Gallery Plaque' }),
        piece('furniture-picture-ember', 7.82, 1.55, 2, { rotY: -HALF_PI, material: 'wood', role: 'art', label: 'Gallery Plaque' }),
        piece('furniture-picture-violet', -2, 1.55, -3.82, { material: 'wood', role: 'art', label: 'Gallery Plaque' }),
        piece('furniture-picture-slate', 2, 1.55, -3.82, { material: 'wood', role: 'art', label: 'Gallery Plaque' }),
        piece('furniture-picture-grove', 6, 1.55, 3.82, { rotY: PI, material: 'wood', role: 'art', label: 'Gallery Plaque' }),
        piece('furniture-bench', 0, y, -2.6, { material: 'wood', role: 'furniture', label: 'Gallery Bench' }),
        piece('ceiling-slab-4x4', -6, 3 + y, -2, { material: wallTone, role: 'ceiling' }),
        piece('ceiling-slab-4x4', -2, 3 + y, -2, { material: wallTone, role: 'ceiling' }),
        piece('ceiling-slab-4x4', 2, 3 + y, -2, { material: wallTone, role: 'ceiling' }),
        piece('ceiling-slab-4x4', 6, 3 + y, -2, { material: wallTone, role: 'ceiling' }),
        piece('ceiling-slab-4x4', -6, 3 + y, 2, { material: wallTone, role: 'ceiling' }),
        piece('ceiling-slab-4x4', -2, 3 + y, 2, { material: wallTone, role: 'ceiling' }),
        piece('ceiling-slab-4x4', 2, 3 + y, 2, { material: wallTone, role: 'ceiling' }),
        piece('ceiling-slab-4x4', 6, 3 + y, 2, { material: wallTone, role: 'ceiling' }),
        piece('ceiling-light', -4, 3.02 + y, 0, { role: 'light', pieceKey: 'gallery-light-west', label: 'Gallery Light' }),
        piece('ceiling-light', 0, 3.02 + y, 0, { role: 'light', pieceKey: 'gallery-light', label: 'Gallery Light' }),
        piece('ceiling-light', 4, 3.02 + y, 0, { role: 'light', pieceKey: 'gallery-light-east', label: 'Gallery Light' }),
        piece('furniture-wall-switch', -5.12, y + 1.08, -3.82, { material: 'brushed-metal', role: 'prop', pieceKey: 'wall-switch', label: 'Wall Light Switch', targetPieceKey: 'gallery-light' }),
    ];
    return pieces;
}

function courtyardPavilionPieces() {
    const stone = 'stone-tile';
    const wood = 'wood';
    const y = TILE_HEIGHT;
    const pieces = [];
    for (const x of [-4, 0, 4]) {
        for (const z of [-4, 0, 4]) {
            pieces.push(floor('floor-tile-4x4', x, 0, z, stone));
        }
    }
    pieces.push(
        piece('raised-platform-4x4', 0, y, 0, { material: stone, role: 'structure' }),
        piece('low-rise-stairs', 0, y, -2.8, { material: stone, role: 'walkable' }),
        piece('low-rise-ramp', 3, y, 0, { rotY: -HALF_PI, material: stone, role: 'walkable' }),
        piece('railing-4x1', 0, y + PLATFORM_HEIGHT, 2.05, { material: 'brushed-metal', role: 'structure' }),
        piece('railing-4x1', -2.05, y + PLATFORM_HEIGHT, 0, { rotY: HALF_PI, material: 'brushed-metal', role: 'structure' }),
        piece('railing-4x1', 2.05, y + PLATFORM_HEIGHT, 1.1, { rotY: HALF_PI, material: 'brushed-metal', role: 'structure' }),
        piece('furniture-bench', -3.4, y, 3.2, { material: wood, role: 'furniture', label: 'Garden Bench' }),
        piece('furniture-bench', 3.4, y, 3.2, { rotY: PI, material: wood, role: 'furniture', label: 'Garden Bench' }),
        piece('furniture-bench', -3.4, y, -3.2, { material: wood, role: 'furniture', label: 'Garden Bench' }),
        piece('corner-pillar', -3.6, y, -3.6, { material: stone, role: 'structure' }),
        piece('corner-pillar', 3.6, y, -3.6, { material: stone, role: 'structure' }),
        piece('corner-pillar', -3.6, y, 3.6, { material: stone, role: 'structure' }),
        piece('corner-pillar', 3.6, y, 3.6, { material: stone, role: 'structure' }),
        piece('overhead-beam-4', -1.8, 3.1, -3.6, { material: wood, role: 'structure' }),
        piece('overhead-beam-4', 1.8, 3.1, -3.6, { material: wood, role: 'structure' }),
        piece('overhead-beam-4', -1.8, 3.1, 3.6, { material: wood, role: 'structure' }),
        piece('overhead-beam-4', 1.8, 3.1, 3.6, { material: wood, role: 'structure' }),
        piece('overhead-beam-4', -3.6, 3.1, -1.8, { rotY: HALF_PI, material: wood, role: 'structure' }),
        piece('overhead-beam-4', -3.6, 3.1, 1.8, { rotY: HALF_PI, material: wood, role: 'structure' }),
        piece('overhead-beam-4', 3.6, 3.1, -1.8, { rotY: HALF_PI, material: wood, role: 'structure' }),
        piece('overhead-beam-4', 3.6, 3.1, 1.8, { rotY: HALF_PI, material: wood, role: 'structure' }),
        piece('overhead-beam-4', -1.8, 3.1, 0, { material: wood, role: 'structure' }),
        piece('overhead-beam-4', 1.8, 3.1, 0, { material: wood, role: 'structure' }),
        piece('overhead-beam-4', 0, 3.1, -1.8, { rotY: HALF_PI, material: wood, role: 'structure' }),
        piece('overhead-beam-4', 0, 3.1, 1.8, { rotY: HALF_PI, material: wood, role: 'structure' }),
        piece('nature-tree', -5.2, y, 5.2, { role: 'nature' }),
        piece('nature-tree', 5.2, y, 5.2, { role: 'nature' }),
        piece('nature-tree', -5.2, y, -5.2, { role: 'nature' }),
        piece('nature-boulder', 5.1, y, -4.6, { role: 'nature' }),
        piece('nature-boulder', -5.0, y, 1.4, { role: 'nature' }),
        piece('nature-bush', 3.1, y, 5.25, { role: 'nature' }),
        piece('nature-bush', -5.25, y, -3.3, { role: 'nature' }),
        piece('furniture-lantern', -3.6, y, 0, { material: 'brushed-metal', role: 'furniture', pieceKey: 'garden-lantern', label: 'Garden Lantern' }),
        piece('furniture-lantern', 3.6, y, -2.4, { material: 'brushed-metal', role: 'furniture', label: 'Garden Lantern' }),
        piece('furniture-lamp-post', 0, y + PLATFORM_HEIGHT, 0, { material: 'brushed-metal', role: 'furniture', pieceKey: 'pavilion-lamp', label: 'Pavilion Lamp' }),
        piece('furniture-picture-frame', 0, 1.45, 3.85, { rotY: PI, material: wood, role: 'art', pieceKey: 'pavilion-plaque', label: 'Pavilion Plaque' }),
        piece('furniture-wall-switch', -3.6, y + 1.08, -3.35, { material: 'brushed-metal', role: 'prop', pieceKey: 'wall-switch', label: 'Pavilion Light Switch', targetPieceKey: 'pavilion-lamp' }),
    );
    return pieces;
}

function sciFiDeckPieces() {
    const deck = 'stone-tile';
    const metal = 'brushed-metal';
    const glass = 'glass';
    const neon = 'neon';
    const y = SLAB_HEIGHT;
    const pieces = [
        floor('floor-slab-8x8', 0, 0, -4, deck),
        floor('floor-slab-8x8', 0, 0, 4, deck),
        wall('glass-wall-4x3', -2, y, -8, 0, glass),
        piece('wall-doorway-4x3', 2, y, -8, { material: metal, role: 'wall', pieceKey: 'entry-door', label: 'Entry Door' }),
        wall('glass-wall-4x3', -2, y, 8, 0, glass),
        wall('glass-wall-4x3', 2, y, 8, 0, glass),
        wall('glass-wall-4x3', -4, y, -6, HALF_PI, glass),
        wall('glass-wall-4x3', -4, y, -2, HALF_PI, glass),
        wall('glass-wall-4x3', -4, y, 2, HALF_PI, glass),
        wall('glass-wall-4x3', -4, y, 6, HALF_PI, glass),
        wall('glass-wall-4x3', 4, y, -6, HALF_PI, glass),
        wall('glass-wall-4x3', 4, y, -2, HALF_PI, glass),
        wall('glass-wall-4x3', 4, y, 2, HALF_PI, glass),
        wall('glass-wall-4x3', 4, y, 6, HALF_PI, glass),
        piece('corner-pillar', -3.7, y, -7.7, { material: neon, role: 'structure' }),
        piece('corner-pillar', 3.7, y, -7.7, { material: neon, role: 'structure' }),
        piece('corner-pillar', -3.7, y, 7.7, { material: neon, role: 'structure' }),
        piece('corner-pillar', 3.7, y, 7.7, { material: neon, role: 'structure' }),
        piece('corner-pillar', -3.7, y, 0, { material: neon, role: 'structure' }),
        piece('corner-pillar', 3.7, y, 0, { material: neon, role: 'structure' }),
        piece('overhead-beam-4', -2, 3.05, -7.85, { material: neon, role: 'structure' }),
        piece('overhead-beam-4', 2, 3.05, -7.85, { material: neon, role: 'structure' }),
        piece('overhead-beam-4', -2, 3.05, 7.85, { material: neon, role: 'structure' }),
        piece('overhead-beam-4', 2, 3.05, 7.85, { material: neon, role: 'structure' }),
        piece('overhead-beam-4', -3.85, 3.05, -2, { rotY: HALF_PI, material: neon, role: 'structure' }),
        piece('overhead-beam-4', -3.85, 3.05, 2, { rotY: HALF_PI, material: neon, role: 'structure' }),
        piece('overhead-beam-4', 3.85, 3.05, -2, { rotY: HALF_PI, material: neon, role: 'structure' }),
        piece('overhead-beam-4', 3.85, 3.05, 2, { rotY: HALF_PI, material: neon, role: 'structure' }),
        piece('ceiling-slab-4x4', -2, 3 + y, -6, { material: metal, role: 'ceiling' }),
        piece('ceiling-slab-4x4', 2, 3 + y, -6, { material: metal, role: 'ceiling' }),
        piece('skylight-panel-4x4', -2, 3 + y, -2, { material: metal, role: 'ceiling' }),
        piece('skylight-panel-4x4', 2, 3 + y, -2, { material: metal, role: 'ceiling' }),
        piece('ceiling-slab-4x4', -2, 3 + y, 2, { material: metal, role: 'ceiling' }),
        piece('ceiling-slab-4x4', 2, 3 + y, 2, { material: metal, role: 'ceiling' }),
        piece('skylight-panel-4x4', -2, 3 + y, 6, { material: metal, role: 'ceiling' }),
        piece('skylight-panel-4x4', 2, 3 + y, 6, { material: metal, role: 'ceiling' }),
        piece('ceiling-light', 0, 3.02 + y, -4, { role: 'light', pieceKey: 'deck-light', label: 'Deck Light' }),
        piece('ceiling-light', 0, 3.02 + y, 4, { role: 'light', label: 'Deck Light' }),
        piece('raised-platform-4x4', 0, y, 5.2, { material: metal, role: 'structure' }),
        piece('low-rise-stairs', 0, y, 2.4, { material: deck, role: 'walkable' }),
        piece('railing-4x1', 0, y + PLATFORM_HEIGHT, 7.15, { material: neon, role: 'structure' }),
        piece('railing-4x1', -2.05, y + PLATFORM_HEIGHT, 5.2, { rotY: HALF_PI, material: metal, role: 'structure' }),
        piece('railing-4x1', 2.05, y + PLATFORM_HEIGHT, 5.2, { rotY: HALF_PI, material: metal, role: 'structure' }),
        piece('furniture-crate', -2.6, y, -5.4, { material: metal, role: 'furniture' }),
        piece('furniture-crate', -1.6, y, -5.4, { material: metal, role: 'furniture' }),
        piece('furniture-desk', 2.2, y, -5.2, { rotY: PI, material: metal, role: 'furniture' }),
        piece('furniture-chair', 2.2, y, -4.25, { material: metal, role: 'furniture', label: 'Console Chair' }),
        piece('furniture-console', 2.2, y + 0.8, -5.15, { rotY: PI, role: 'furniture', pieceKey: 'deck-console', label: 'Deck Console' }),
        piece('furniture-lamp-post', 0, y + PLATFORM_HEIGHT, 5.2, { material: neon, role: 'furniture', pieceKey: 'deck-lamp', label: 'Deck Lamp' }),
        piece('furniture-wall-switch', 2.88, y + 1.08, -7.82, { material: 'brushed-metal', role: 'prop', pieceKey: 'wall-switch', label: 'Wall Light Switch', targetPieceKey: 'deck-lamp' }),
    ];
    return pieces;
}

function cozyRoomLights() {
    return [
        light('warm-lamp', -3.15, 2.55, -3.15, { intensity: 1.5, distance: 9 }),
        light('warm-lamp', 0, 2.95, 0, { intensity: 1.35, distance: 8 }),
        light('wall-sconce', 3.2, 2.2, 0.4, { intensity: 1.05, distance: 7 }),
    ];
}

function galleryHallLights() {
    return [
        light('spotlight', -4, 3.05, 0, { intensity: 2.0, distance: 12 }),
        light('spotlight', 0, 3.05, 0, { intensity: 2.0, distance: 12 }),
        light('spotlight', 4, 3.05, 0, { intensity: 2.0, distance: 12 }),
        light('warm-lamp', -6.5, 2.4, -2.8, { intensity: 1.1, distance: 8 }),
    ];
}

function courtyardPavilionLights() {
    return [
        light('warm-lamp', -3.6, 1.7, 0, { intensity: 1.25, distance: 8 }),
        light('warm-lamp', 3.6, 1.7, -2.4, { intensity: 1.25, distance: 8 }),
        light('warm-lamp', 0, 3.15, 0, { intensity: 1.45, distance: 10 }),
    ];
}

function sciFiDeckLights() {
    return [
        light('crystal-orb', 0, 2.95, -4, { intensity: 1.5, distance: 10, color: '#9be7ff' }),
        light('crystal-orb', 0, 2.95, 4, { intensity: 1.5, distance: 10, color: '#9be7ff' }),
        light('crystal-orb', 2.2, 1.35, -5.1, { intensity: 1.2, distance: 6, color: '#7af0ff' }),
        light('spotlight', 0, 3.05, 5.2, { intensity: 1.8, distance: 12, color: '#d7f6ff' }),
    ];
}

const TEMPLATES = [
    {
        id: 'cozy-room',
        name: 'Cozy Room',
        summary: 'Warm wood-floored room with brick and sand walls, a framed door, glass window, sofa, table, chairs, books, art, and lamps.',
        size: '8 × 8 m',
        pieces: cozyRoomPieces(),
        lights: cozyRoomLights(),
    },
    {
        id: 'gallery-hall',
        name: 'Gallery Hall',
        summary: 'Light stone hall with overhead arches, pedestals, sculptures, distinct paintings, and gallery lighting.',
        size: '16 × 8 m',
        pieces: galleryHallPieces(),
        lights: galleryHallLights(),
    },
    {
        id: 'courtyard-pavilion',
        name: 'Courtyard Pavilion',
        summary: 'Stone plaza with a 0.5 m stage, flush stairs and ramp, full pergola, seated trees, benches, railings, and lanterns.',
        size: '12 × 12 m',
        pieces: courtyardPavilionPieces(),
        lights: courtyardPavilionLights(),
    },
    {
        id: 'sci-fi-deck',
        name: 'Sci-Fi Deck',
        summary: 'Bright deck with glass walls, skylights, neon trim, a clear path to the overlook, console desk, and cool lighting.',
        size: '8 × 16 m',
        pieces: sciFiDeckPieces(),
        lights: sciFiDeckLights(),
    },
];

const TEMPLATES_BY_ID = new Map(TEMPLATES.map((entry) => [entry.id, entry]));

function clonePiece(item) {
    return {
        ...item,
        position: [...item.position],
        rotation: [...item.rotation],
        scale: [...item.scale],
        pieceKey: item.pieceKey || '',
        label: item.label || '',
        targetPieceKey: item.targetPieceKey || '',
    };
}

function cloneLight(item) {
    return {
        ...item,
        position: [...item.position],
        rotation: [...(item.rotation || [0, 0, 0])],
    };
}

/**
 * List room templates.
 * @returns {*}
 */
export function listRoomTemplates() {
    return TEMPLATES.map((entry) => ({
        id: entry.id,
        name: entry.name,
        summary: entry.summary,
        size: entry.size,
        pieceCount: entry.pieces.length,
    }));
}

/**
 * Return room template.
 * @param {string} id
 * @returns {object}
 */
export function getRoomTemplate(id) {
    const entry = TEMPLATES_BY_ID.get(id);
    if (!entry) return null;
    return {
        ...entry,
        pieces: entry.pieces.map(clonePiece),
        lights: (entry.lights || []).map(cloneLight),
    };
}

/**
 * Parse starter dimensions.
 * @param {string} text
 * @returns {object}
 */
export function parseStarterDimensions(text) {
    const nums = String(text || '').match(/[\d.]+/g);
    if (!nums || nums.length < 3) return { width: 1, height: 1, depth: 1 };
    return {
        width: Number(nums[0]) || 1,
        height: Number(nums[1]) || 1,
        depth: Number(nums[2]) || 1,
    };
}

/**
 * Catalog size.
 * @param {string} text
 * @returns {object}
 */
export function catalogSize(text) {
    const size = parseStarterDimensions(text);
    if (Math.abs(size.width - size.height) < 0.001 && size.depth < Math.min(size.width, size.height) * 0.5) {
        return { width: size.width, height: size.depth, depth: size.height };
    }
    return size;
}

/**
 * Piece aabb.
 * @param {*} item
 * @returns {object}
 */
export function pieceAabb(item) {
    const catalog = getStarterItem(item.starterId);
    const size = catalogSize(catalog?.dimensions);
    const rotY = item.rotation?.[1] || 0;
    const c = Math.abs(Math.cos(rotY));
    const s = Math.abs(Math.sin(rotY));
    const hx = (size.width * c + size.depth * s) * (item.scale?.[0] || 1) / 2;
    const hz = (size.width * s + size.depth * c) * (item.scale?.[2] || 1) / 2;
    const height = size.height * (item.scale?.[1] || 1);
    const [x, y, z] = item.position;
    return {
        min: [x - hx, y, z - hz],
        max: [x + hx, y + height, z + hz],
    };
}

/**
 * Aabb overlap volume.
 * @param {*} a
 * @param {*} b
 * @param {number} epsilon
 * @returns {number}
 */
export function aabbOverlapVolume(a, b, epsilon = 0.02) {
    const dx = Math.min(a.max[0], b.max[0]) - Math.max(a.min[0], b.min[0]);
    const dy = Math.min(a.max[1], b.max[1]) - Math.max(a.min[1], b.min[1]);
    const dz = Math.min(a.max[2], b.max[2]) - Math.max(a.min[2], b.min[2]);
    if (dx <= epsilon || dy <= epsilon || dz <= epsilon) return 0;
    return dx * dy * dz;
}

/**
 * Offset template pieces.
 * @param {Array} pieces
 * @param {number} origin
 * @returns {*}
 */
export function offsetTemplatePieces(pieces, origin = [0, 0, 0]) {
    const ox = Number(origin[0]) || 0;
    const oy = Number(origin[1]) || 0;
    const oz = Number(origin[2]) || 0;
    return (pieces || []).map((item) => ({
        ...item,
        position: [item.position[0] + ox, item.position[1] + oy, item.position[2] + oz],
        rotation: [...item.rotation],
        scale: [...item.scale],
    }));
}

/**
 * Offset template lights.
 * @param {Array} lights
 * @param {number} origin
 * @returns {*}
 */
export function offsetTemplateLights(lights, origin = [0, 0, 0]) {
    const ox = Number(origin[0]) || 0;
    const oy = Number(origin[1]) || 0;
    const oz = Number(origin[2]) || 0;
    return (lights || []).map((item) => ({
        ...item,
        position: [item.position[0] + ox, item.position[1] + oy, item.position[2] + oz],
        rotation: [...(item.rotation || [0, 0, 0])],
    }));
}

/**
 * Material config for piece.
 * @param {*} item
 * @returns {*|null}
 */
export function materialConfigForPiece(item) {
    if (!item?.material) return null;
    if (!isProceduralPreset(item.material)) return null;
    return configFromPreset(item.material);
}

function floorThickness(item) {
    return catalogSize(getStarterItem(item.starterId)?.dimensions).height;
}

function floorTopY(template) {
    const floors = (template.pieces || []).filter((item) => item.role === 'floor');
    if (!floors.length) return 0;
    return Math.max(...floors.map((item) => (item.position[1] || 0) + floorThickness(item)));
}

function pieceHeight(item) {
    const size = catalogSize(getStarterItem(item.starterId)?.dimensions);
    return size.height * (item.scale?.[1] || 1);
}

/**
 * Room template bounds.
 * @param {*} template
 * @param {number} origin
 * @returns {object}
 */
export function roomTemplateBounds(template, origin = [0, 0, 0]) {
    const pieces = offsetTemplatePieces(template?.pieces || [], origin);
    if (!pieces.length) {
        return { min: [0, 0, 0], max: [1, 1, 1], center: [0.5, 0.5, 0.5], size: [1, 1, 1] };
    }
    const boxes = pieces.map(pieceAabb);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const box of boxes) {
        for (let i = 0; i < 3; i += 1) {
            min[i] = Math.min(min[i], box.min[i]);
            max[i] = Math.max(max[i], box.max[i]);
        }
    }
    const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    const center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
    return { min, max, center, size };
}

/**
 * Room template view pose.
 * @param {*} template
 * @param {number} origin
 * @returns {object}
 */
export function roomTemplateViewPose(template, origin = [0, 0, 0]) {
    const bounds = roomTemplateBounds(template, origin);
    const span = Math.max(bounds.size[0], bounds.size[2], 6);
    return {
        position: [
            bounds.center[0] + span * 0.7,
            Math.max(4.6, bounds.min[1] + span * 0.42),
            bounds.center[2] + span * 0.95,
        ],
        target: [bounds.center[0], Math.max(1.2, bounds.min[1] + 1.35), bounds.center[2]],
    };
}

/**
 * Validate room template.
 * @param {*} template
 * @returns {object}
 */
export function validateRoomTemplate(template) {
    const errors = [];
    if (!template?.id || !template?.pieces?.length) {
        return { ok: false, errors: ['Template is missing pieces.'] };
    }
    for (const [index, item] of template.pieces.entries()) {
        const catalog = getStarterItem(item.starterId);
        if (!catalog) {
            errors.push(`Piece ${index} uses unknown starter id ${item.starterId}.`);
            continue;
        }
        if (!Array.isArray(item.position) || item.position.length < 3
            || item.position.some((value) => !Number.isFinite(value))) {
            errors.push(`Piece ${index} (${item.starterId}) has an invalid position.`);
        }
        if (!Array.isArray(item.rotation) || item.rotation.length < 3
            || item.rotation.some((value) => !Number.isFinite(value))) {
            errors.push(`Piece ${index} (${item.starterId}) has an invalid rotation.`);
        }
        if (item.material && !isProceduralPreset(item.material)) {
            errors.push(`Piece ${index} (${item.starterId}) uses unknown material ${item.material}.`);
        }
        if (TRIMESH_IDS.has(item.starterId) && catalog.colliderMode !== 'trimesh') {
            errors.push(`Piece ${index} (${item.starterId}) lost its trimesh collider.`);
        }
    }

    const floors = template.pieces.filter((item) => item.role === 'floor');
    for (let i = 0; i < floors.length; i += 1) {
        for (let j = i + 1; j < floors.length; j += 1) {
            const volume = aabbOverlapVolume(pieceAabb(floors[i]), pieceAabb(floors[j]));
            if (volume > 0.05) {
                errors.push(`Floors ${floors[i].starterId} and ${floors[j].starterId} overlap.`);
            }
        }
    }

    const walls = template.pieces.filter((item) => item.role === 'wall');
    for (let i = 0; i < walls.length; i += 1) {
        for (let j = i + 1; j < walls.length; j += 1) {
            const sameFacing = Math.abs((walls[i].rotation[1] || 0) - (walls[j].rotation[1] || 0)) < 0.01;
            if (!sameFacing) continue;
            const volume = aabbOverlapVolume(pieceAabb(walls[i]), pieceAabb(walls[j]), 0.05);
            if (volume > 0.08) {
                errors.push(`Walls ${walls[i].starterId} and ${walls[j].starterId} overlap.`);
            }
        }
    }

    const top = floorTopY(template);
    for (const item of walls) {
        if ((item.position[1] || 0) + 0.001 < top) {
            errors.push(`Wall ${item.starterId} sits inside the floor instead of on top of it.`);
        }
    }

    const grounded = template.pieces.filter((item) => (
        item.role === 'furniture' || item.role === 'nature' || item.role === 'walkable' || item.role === 'art'
    ));
    for (const item of grounded) {
        if (PICTURE_IDS.has(item.starterId)) continue;
        if (item.starterId.startsWith('furniture-sculpture')) continue;
        if (item.starterId === 'furniture-console') continue;
        if ((item.position[1] || 0) + 0.001 < top) {
            errors.push(`${item.starterId} sits below the floor surface.`);
        }
    }

    const platforms = template.pieces.filter((item) => item.starterId === 'raised-platform-4x4');
    const stairs = template.pieces.filter((item) => STAIR_IDS.has(item.starterId) || RAMP_IDS.has(item.starterId));
    if (platforms.length && stairs.length) {
        for (const stair of stairs) {
            const rise = pieceHeight(stair);
            const nearest = platforms
                .map((platform) => ({
                    platform,
                    dist: Math.hypot(
                        platform.position[0] - stair.position[0],
                        platform.position[2] - stair.position[2],
                    ),
                }))
                .sort((a, b) => a.dist - b.dist)[0];
            const platformRise = pieceHeight(nearest.platform);
            if (Math.abs(rise - platformRise) > 0.08) {
                errors.push(`${stair.starterId} rise ${rise} m does not match platform height ${platformRise} m.`);
            }
            const stairBox = pieceAabb(stair);
            const platformBox = pieceAabb(nearest.platform);
            const gapX = Math.max(0, Math.max(platformBox.min[0] - stairBox.max[0], stairBox.min[0] - platformBox.max[0]));
            const gapZ = Math.max(0, Math.max(platformBox.min[2] - stairBox.max[2], stairBox.min[2] - platformBox.max[2]));
            if (gapX > 0.08 || gapZ > 0.08) {
                errors.push(`${stair.starterId} does not meet the platform flush.`);
            }
        }
    }

    const pictures = template.pieces.filter((item) => PICTURE_IDS.has(item.starterId));
    const windows = template.pieces.filter((item) => item.starterId === 'wall-window-4x3');
    for (const picture of pictures) {
        for (const window of windows) {
            if (aabbOverlapVolume(pieceAabb(picture), pieceAabb(window), 0.01) > 0.002) {
                errors.push(`Picture ${picture.starterId} overlaps a window.`);
            }
        }
    }

    const solids = template.pieces.filter((item) => (
        (item.role === 'furniture' || item.role === 'art' || item.role === 'nature')
        && item.starterId !== 'furniture-rug'
        && item.starterId !== 'furniture-rug-large'
        && !PICTURE_IDS.has(item.starterId)
    ));
    for (let i = 0; i < solids.length; i += 1) {
        for (let j = i + 1; j < solids.length; j += 1) {
            if (aabbOverlapVolume(pieceAabb(solids[i]), pieceAabb(solids[j]), 0.04) > 0.12) {
                errors.push(`${solids[i].starterId} overlaps ${solids[j].starterId}.`);
            }
        }
    }

    const lights = template.lights || [];
    if (!lights.length) {
        errors.push('Template is missing light sources.');
    }
    for (const [index, item] of lights.entries()) {
        if (!LIGHT_FIXTURES[item.fixture]) {
            errors.push(`Light ${index} uses unknown fixture ${item.fixture}.`);
        }
        if (!Array.isArray(item.position) || item.position.length < 3
            || item.position.some((value) => !Number.isFinite(value))) {
            errors.push(`Light ${index} has an invalid position.`);
        }
    }

    return { ok: errors.length === 0, errors };
}

/**
 * Required trimesh ids.
 * @param {*} template
 * @returns {Array}
 */
export function requiredTrimeshIds(template) {
    return [...new Set((template?.pieces || [])
        .map((item) => item.starterId)
        .filter((id) => TRIMESH_IDS.has(id)))];
}

const PICTURE_SIGN_IDS = new Set([
    'furniture-picture-frame',
    'furniture-picture-grove',
    'furniture-picture-tide',
    'furniture-picture-ember',
    'furniture-picture-violet',
    'furniture-picture-slate',
    'furniture-console',
]);

const DOOR_HANDLE_OFFSET = [-0.44, 1.06, 0.6];
const SWITCH_OFFSET = [0, 0.09, 0.04];

function mechanism(label, action, extras = {}) {
    return {
        label,
        localOffset: extras.localOffset || [0, 1, 0.35],
        range: extras.range || 2,
        trigger: extras.trigger || 'use',
        action,
    };
}

function pieceIndexByKey(pieces, pieceKey) {
    if (!pieceKey) return -1;
    return (pieces || []).findIndex((item) => item.pieceKey === pieceKey);
}

function emitSwitchAction(template, piece) {
    const sciFi = template?.id === 'sci-fi-deck';
    return {
        kind: 'emit',
        event: 'toggle_emissive',
        targetPieceKey: piece.targetPieceKey || '',
        payload: {
            intensity: sciFi ? 1.8 : 1.5,
            color: sciFi ? '#9be7ff' : '#ffd9a0',
            linkLight: true,
        },
    };
}

/** Built-in behaviors plus Object-to-Object emit mechanisms for each prefabricated room. */
export function templateInteractionBindings(template) {
    const id = template?.id || '';
    const pieces = template?.pieces || [];
    const bindings = [];
    pieces.forEach((piece, index) => {
        if (piece.starterId === 'wall-doorway-4x3') {
            bindings.push({
                index,
                pieceKey: piece.pieceKey || 'entry-door',
                point: mechanism('Open door', {
                    kind: 'behavior',
                    behaviorType: 'door',
                    doorMotion: id === 'sci-fi-deck' ? 'slide' : 'swing',
                }, { localOffset: DOOR_HANDLE_OFFSET }),
            });
        }
        if (piece.starterId === 'furniture-chair' || piece.starterId === 'furniture-sofa' || piece.starterId === 'furniture-bench') {
            bindings.push({
                index,
                pieceKey: piece.pieceKey || '',
                point: mechanism('Sit down', {
                    kind: 'behavior',
                    behaviorType: 'seat',
                    seatHeight: piece.starterId === 'furniture-sofa' ? 0.42 : 0.45,
                }, { localOffset: [0, 0.55, 0.28] }),
            });
        }
        if (PICTURE_SIGN_IDS.has(piece.starterId)) {
            bindings.push({
                index,
                pieceKey: piece.pieceKey || '',
                point: mechanism('Read note', {
                    kind: 'behavior',
                    behaviorType: 'info_sign',
                    title: piece.label || template?.name || 'Info',
                    text: template?.summary || 'Look around.',
                }, { localOffset: [0, 0.45, 0.08], range: 2.2 }),
            });
        }
        if (piece.starterId === 'furniture-wall-switch') {
            const targetPieceKey = piece.targetPieceKey || '';
            const targetPieceIndex = pieceIndexByKey(pieces, targetPieceKey);
            bindings.push({
                index,
                pieceKey: piece.pieceKey || 'wall-switch',
                targetPieceKey,
                targetPieceIndex,
                point: mechanism('Toggle lamp', emitSwitchAction(template, piece), {
                    localOffset: SWITCH_OFFSET,
                    range: 2,
                }),
            });
        }
    });
    return bindings;
}

/**
 * Find template piece index.
 * @param {*} template
 * @param {object} options Fields: pieceKey, pieceIndex.
 * @returns {void}
 */
export function findTemplatePieceIndex(template, { pieceKey = '', pieceIndex = -1 } = {}) {
    const pieces = template?.pieces || [];
    if (Number.isInteger(pieceIndex) && pieceIndex >= 0 && pieceIndex < pieces.length) return pieceIndex;
    return pieceIndexByKey(pieces, pieceKey);
}
