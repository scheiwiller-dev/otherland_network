/**
 * One-click starter room templates.
 * Each piece reuses a Starter Kit catalogue id plus a PR2 procedural material
 * preset, so placement stays on the existing GLB hash-deduped pipeline.
 */
import { getStarterItem } from './catalog.js';
import { isProceduralPreset } from '../../materials/proceduralTextures.js';
import { configFromPreset } from '../../materials/materialConfig.js';

export const ROOM_TEMPLATE_IDS = [
    'cozy-room',
    'gallery-hall',
    'courtyard-pavilion',
    'sci-fi-deck',
];

const HALF_PI = Math.PI / 2;
const PI = Math.PI;

const TRIMESH_IDS = new Set([
    'walkable-ramp',
    'straight-stairs',
    'wall-doorway-4x3',
    'wall-window-4x3',
    'archway-4x3',
    'railing-4x1',
    'sloped-roof-4x4',
    'nature-tree',
    'nature-boulder',
    'nature-bush',
]);

function piece(starterId, x, y, z, {
    rotY = 0,
    rotX = 0,
    rotZ = 0,
    scale = [1, 1, 1],
    material = null,
    role = 'prop',
} = {}) {
    return {
        starterId,
        position: [x, y, z],
        rotation: [rotX, rotY, rotZ],
        scale: [...scale],
        material,
        role,
    };
}

function wall(starterId, x, y, z, rotY, material) {
    return piece(starterId, x, y, z, { rotY, material, role: 'wall' });
}

function floor(starterId, x, y, z, material) {
    return piece(starterId, x, y, z, { material, role: 'floor' });
}

function cozyRoomPieces() {
    const brick = 'brick';
    const plaster = 'concrete';
    const wood = 'wood';
    const pieces = [
        floor('floor-slab-8x8', 0, 0, 0, wood),
        wall('wall-doorway-4x3', -2, 0, -4, 0, brick),
        wall('solid-wall-4x3', 2, 0, -4, 0, brick),
        wall('solid-wall-4x3', -2, 0, 4, 0, plaster),
        wall('wall-window-4x3', 2, 0, 4, 0, plaster),
        wall('solid-wall-4x3', -4, 0, -2, HALF_PI, brick),
        wall('solid-wall-4x3', -4, 0, 2, HALF_PI, brick),
        wall('solid-wall-4x3', 4, 0, -2, HALF_PI, plaster),
        wall('solid-wall-4x3', 4, 0, 2, HALF_PI, plaster),
        piece('ceiling-slab-4x4', -2, 3, -2, { material: plaster, role: 'ceiling' }),
        piece('ceiling-slab-4x4', 2, 3, -2, { material: plaster, role: 'ceiling' }),
        piece('ceiling-slab-4x4', -2, 3, 2, { material: plaster, role: 'ceiling' }),
        piece('ceiling-slab-4x4', 2, 3, 2, { material: plaster, role: 'ceiling' }),
        piece('furniture-rug', 0, 0.15, 0.15, { material: 'carpet', role: 'furniture' }),
        piece('furniture-sofa', 0, 0.15, 2.35, { rotY: PI, material: 'carpet', role: 'furniture' }),
        piece('furniture-table', 0, 0.15, 0.35, { material: wood, role: 'furniture' }),
        piece('furniture-lamp-post', -3.15, 0.15, -3.15, { material: 'brushed-metal', role: 'furniture' }),
        piece('furniture-potted-plant', 3.15, 0.15, -3.15, { role: 'furniture' }),
        piece('furniture-picture-frame', -3.82, 1.45, 0, { rotY: HALF_PI, material: wood, role: 'furniture' }),
        piece('furniture-bookshelf', 3.55, 0.15, 2.4, { rotY: -HALF_PI, material: wood, role: 'furniture' }),
    ];
    return pieces;
}

function galleryHallPieces() {
    const marble = 'marble';
    const slate = 'dark-slate';
    const stone = 'stone-tile';
    const pieces = [
        floor('floor-slab-8x8', -4, 0, 0, marble),
        floor('floor-slab-8x8', 4, 0, 0, marble),
        wall('wall-doorway-4x3', -6, 0, -4, 0, slate),
        wall('solid-wall-4x3', -2, 0, -4, 0, slate),
        wall('solid-wall-4x3', 2, 0, -4, 0, slate),
        wall('solid-wall-4x3', 6, 0, -4, 0, slate),
        wall('archway-4x3', -6, 0, 4, 0, stone),
        wall('wall-window-4x3', -2, 0, 4, 0, slate),
        wall('wall-window-4x3', 2, 0, 4, 0, slate),
        wall('solid-wall-4x3', 6, 0, 4, 0, slate),
        wall('solid-wall-4x3', -8, 0, -2, HALF_PI, slate),
        wall('solid-wall-4x3', -8, 0, 2, HALF_PI, slate),
        wall('solid-wall-4x3', 8, 0, -2, HALF_PI, slate),
        wall('solid-wall-4x3', 8, 0, 2, HALF_PI, slate),
        piece('corner-pillar', -6, 0, -2, { material: marble, role: 'structure' }),
        piece('corner-pillar', -6, 0, 2, { material: marble, role: 'structure' }),
        piece('corner-pillar', 6, 0, -2, { material: marble, role: 'structure' }),
        piece('corner-pillar', 6, 0, 2, { material: marble, role: 'structure' }),
        piece('archway-4x3', 0, 0, 0, { rotY: HALF_PI, material: stone, role: 'structure' }),
        piece('furniture-pedestal', -4.5, 0.15, -1.6, { material: marble, role: 'furniture' }),
        piece('furniture-pedestal', -4.5, 0.15, 1.6, { material: marble, role: 'furniture' }),
        piece('furniture-pedestal', 4.5, 0.15, -1.6, { material: marble, role: 'furniture' }),
        piece('furniture-pedestal', 4.5, 0.15, 1.6, { material: marble, role: 'furniture' }),
        piece('furniture-picture-frame', -7.82, 1.45, -2, { rotY: HALF_PI, material: 'wood', role: 'art' }),
        piece('furniture-picture-frame', -7.82, 1.45, 2, { rotY: HALF_PI, material: 'wood', role: 'art' }),
        piece('furniture-picture-frame', 7.82, 1.45, -2, { rotY: -HALF_PI, material: 'wood', role: 'art' }),
        piece('furniture-picture-frame', 7.82, 1.45, 2, { rotY: -HALF_PI, material: 'wood', role: 'art' }),
        piece('furniture-picture-frame', -2, 1.45, -3.82, { material: 'wood', role: 'art' }),
        piece('furniture-picture-frame', 2, 1.45, -3.82, { material: 'wood', role: 'art' }),
        piece('furniture-picture-frame', -2, 1.45, 3.82, { rotY: PI, material: 'wood', role: 'art' }),
        piece('furniture-picture-frame', 2, 1.45, 3.82, { rotY: PI, material: 'wood', role: 'art' }),
        piece('furniture-bench', 0, 0.15, -2.6, { material: 'wood', role: 'furniture' }),
        piece('ceiling-slab-4x4', -6, 3, -2, { material: slate, role: 'ceiling' }),
        piece('ceiling-slab-4x4', -2, 3, -2, { material: slate, role: 'ceiling' }),
        piece('ceiling-slab-4x4', 2, 3, -2, { material: slate, role: 'ceiling' }),
        piece('ceiling-slab-4x4', 6, 3, -2, { material: slate, role: 'ceiling' }),
        piece('ceiling-slab-4x4', -6, 3, 2, { material: slate, role: 'ceiling' }),
        piece('ceiling-slab-4x4', -2, 3, 2, { material: slate, role: 'ceiling' }),
        piece('ceiling-slab-4x4', 2, 3, 2, { material: slate, role: 'ceiling' }),
        piece('ceiling-slab-4x4', 6, 3, 2, { material: slate, role: 'ceiling' }),
    ];
    return pieces;
}

function courtyardPavilionPieces() {
    const stone = 'stone-tile';
    const wood = 'wood';
    const pieces = [];
    for (const x of [-4, 0, 4]) {
        for (const z of [-4, 0, 4]) {
            pieces.push(floor('floor-tile-4x4', x, 0, z, stone));
        }
    }
    pieces.push(
        piece('raised-platform-4x4', 0, 0.1, 0, { material: stone, role: 'structure' }),
        piece('straight-stairs', 0, 0.1, -4, { material: stone, role: 'walkable' }),
        piece('walkable-ramp', 4, 0.1, 0, { rotY: -HALF_PI, material: stone, role: 'walkable' }),
        piece('railing-4x1', 0, 0.6, 2.05, { material: 'brushed-metal', role: 'structure' }),
        piece('railing-4x1', -2.05, 0.6, 0, { rotY: HALF_PI, material: 'brushed-metal', role: 'structure' }),
        piece('railing-4x1', 2.05, 0.6, 1.1, { rotY: HALF_PI, material: 'brushed-metal', role: 'structure' }),
        piece('furniture-bench', -3.4, 0.1, 3.2, { material: wood, role: 'furniture' }),
        piece('furniture-bench', 3.4, 0.1, 3.2, { rotY: PI, material: wood, role: 'furniture' }),
        piece('furniture-bench', -3.4, 0.1, -3.2, { material: wood, role: 'furniture' }),
        piece('corner-pillar', -3.6, 0.1, -3.6, { material: stone, role: 'structure' }),
        piece('corner-pillar', 3.6, 0.1, -3.6, { material: stone, role: 'structure' }),
        piece('corner-pillar', -3.6, 0.1, 3.6, { material: stone, role: 'structure' }),
        piece('corner-pillar', 3.6, 0.1, 3.6, { material: stone, role: 'structure' }),
        piece('overhead-beam-4', -1.8, 3.1, -3.6, { material: wood, role: 'structure' }),
        piece('overhead-beam-4', 1.8, 3.1, -3.6, { material: wood, role: 'structure' }),
        piece('overhead-beam-4', -1.8, 3.1, 3.6, { material: wood, role: 'structure' }),
        piece('overhead-beam-4', 1.8, 3.1, 3.6, { material: wood, role: 'structure' }),
        piece('overhead-beam-4', -3.6, 3.1, -1.8, { rotY: HALF_PI, material: wood, role: 'structure' }),
        piece('overhead-beam-4', -3.6, 3.1, 1.8, { rotY: HALF_PI, material: wood, role: 'structure' }),
        piece('overhead-beam-4', 3.6, 3.1, -1.8, { rotY: HALF_PI, material: wood, role: 'structure' }),
        piece('overhead-beam-4', 3.6, 3.1, 1.8, { rotY: HALF_PI, material: wood, role: 'structure' }),
        piece('nature-tree', -5.2, 0, 5.2, { role: 'nature' }),
        piece('nature-tree', 5.2, 0, 5.2, { role: 'nature' }),
        piece('nature-tree', -5.2, 0, -5.2, { role: 'nature' }),
        piece('nature-boulder', 5.1, 0, -4.6, { role: 'nature' }),
        piece('nature-boulder', -5.0, 0, 1.4, { role: 'nature' }),
        piece('nature-bush', 4.8, 0, 4.6, { role: 'nature' }),
        piece('nature-bush', -4.8, 0, -1.2, { role: 'nature' }),
        piece('furniture-lamp-post', 0, 0.6, 0, { material: 'brushed-metal', role: 'furniture' }),
    );
    return pieces;
}

function sciFiDeckPieces() {
    const slate = 'dark-slate';
    const metal = 'brushed-metal';
    const glass = 'glass';
    const neon = 'neon';
    const pieces = [
        floor('floor-slab-8x8', 0, 0, -4, slate),
        floor('floor-slab-8x8', 0, 0, 4, slate),
        wall('glass-wall-4x3', -2, 0, -8, 0, glass),
        wall('wall-doorway-4x3', 2, 0, -8, 0, metal),
        wall('glass-wall-4x3', -2, 0, 8, 0, glass),
        wall('glass-wall-4x3', 2, 0, 8, 0, glass),
        wall('glass-wall-4x3', -4, 0, -6, HALF_PI, glass),
        wall('glass-wall-4x3', -4, 0, -2, HALF_PI, glass),
        wall('glass-wall-4x3', -4, 0, 2, HALF_PI, glass),
        wall('glass-wall-4x3', -4, 0, 6, HALF_PI, glass),
        wall('glass-wall-4x3', 4, 0, -6, HALF_PI, glass),
        wall('glass-wall-4x3', 4, 0, -2, HALF_PI, glass),
        wall('glass-wall-4x3', 4, 0, 2, HALF_PI, glass),
        wall('glass-wall-4x3', 4, 0, 6, HALF_PI, glass),
        piece('corner-pillar', -3.7, 0.15, -7.7, { material: neon, role: 'structure' }),
        piece('corner-pillar', 3.7, 0.15, -7.7, { material: neon, role: 'structure' }),
        piece('corner-pillar', -3.7, 0.15, 7.7, { material: neon, role: 'structure' }),
        piece('corner-pillar', 3.7, 0.15, 7.7, { material: neon, role: 'structure' }),
        piece('corner-pillar', -3.7, 0.15, 0, { material: neon, role: 'structure' }),
        piece('corner-pillar', 3.7, 0.15, 0, { material: neon, role: 'structure' }),
        piece('overhead-beam-4', -2, 3.05, -7.85, { material: neon, role: 'structure' }),
        piece('overhead-beam-4', 2, 3.05, -7.85, { material: neon, role: 'structure' }),
        piece('overhead-beam-4', -2, 3.05, 7.85, { material: neon, role: 'structure' }),
        piece('overhead-beam-4', 2, 3.05, 7.85, { material: neon, role: 'structure' }),
        piece('raised-platform-4x4', 0, 0.15, 5.2, { material: metal, role: 'structure' }),
        piece('straight-stairs', 0, 0.15, 1.2, { material: slate, role: 'walkable' }),
        piece('railing-4x1', 0, 0.65, 7.15, { material: neon, role: 'structure' }),
        piece('railing-4x1', -2.05, 0.65, 5.2, { rotY: HALF_PI, material: metal, role: 'structure' }),
        piece('railing-4x1', 2.05, 0.65, 5.2, { rotY: HALF_PI, material: metal, role: 'structure' }),
        piece('furniture-crate', -2.6, 0.15, -5.4, { material: metal, role: 'furniture' }),
        piece('furniture-crate', -1.6, 0.15, -5.4, { material: metal, role: 'furniture' }),
        piece('furniture-desk', 2.2, 0.15, -5.2, { rotY: PI, material: metal, role: 'furniture' }),
        piece('furniture-lamp-post', 0, 0.65, 5.2, { material: neon, role: 'furniture' }),
        piece('half-wall-4x1.2', 0, 0.15, -2.4, { material: metal, role: 'structure' }),
    ];
    return pieces;
}

const TEMPLATES = [
    {
        id: 'cozy-room',
        name: 'Cozy Room',
        summary: '8×8 m wood-floored room with brick and plaster walls, a doorway, a window, furniture, and a picture frame.',
        size: '8 × 8 m',
        pieces: cozyRoomPieces(),
    },
    {
        id: 'gallery-hall',
        name: 'Gallery Hall',
        summary: 'Marble and slate hall with pillars, an archway, display plinths, and wall-mounted frames ready for art.',
        size: '16 × 8 m',
        pieces: galleryHallPieces(),
    },
    {
        id: 'courtyard-pavilion',
        name: 'Courtyard Pavilion',
        summary: 'Open-air stone plaza with a raised stage, walkable ramp and stairs, railings, benches, pergola, trees, and boulders.',
        size: '12 × 12 m',
        pieces: courtyardPavilionPieces(),
    },
    {
        id: 'sci-fi-deck',
        name: 'Sci-Fi Deck',
        summary: 'Dark-slate and brushed-metal deck with glass partitions, neon trim, and a raised overlook.',
        size: '8 × 16 m',
        pieces: sciFiDeckPieces(),
    },
];

const TEMPLATES_BY_ID = new Map(TEMPLATES.map((entry) => [entry.id, entry]));

export function listRoomTemplates() {
    return TEMPLATES.map((entry) => ({
        id: entry.id,
        name: entry.name,
        summary: entry.summary,
        size: entry.size,
        pieceCount: entry.pieces.length,
    }));
}

export function getRoomTemplate(id) {
    const entry = TEMPLATES_BY_ID.get(id);
    if (!entry) return null;
    return {
        ...entry,
        pieces: entry.pieces.map((item) => ({
            ...item,
            position: [...item.position],
            rotation: [...item.rotation],
            scale: [...item.scale],
        })),
    };
}

export function parseStarterDimensions(text) {
    const nums = String(text || '').match(/[\d.]+/g);
    if (!nums || nums.length < 3) return { width: 1, height: 1, depth: 1 };
    return {
        width: Number(nums[0]) || 1,
        height: Number(nums[1]) || 1,
        depth: Number(nums[2]) || 1,
    };
}

export function pieceAabb(item) {
    const catalog = getStarterItem(item.starterId);
    const size = parseStarterDimensions(catalog?.dimensions);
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

export function aabbOverlapVolume(a, b, epsilon = 0.02) {
    const dx = Math.min(a.max[0], b.max[0]) - Math.max(a.min[0], b.min[0]);
    const dy = Math.min(a.max[1], b.max[1]) - Math.max(a.min[1], b.min[1]);
    const dz = Math.min(a.max[2], b.max[2]) - Math.max(a.min[2], b.min[2]);
    if (dx <= epsilon || dy <= epsilon || dz <= epsilon) return 0;
    return dx * dy * dz;
}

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

export function materialConfigForPiece(item) {
    if (!item?.material) return null;
    if (!isProceduralPreset(item.material)) return null;
    return configFromPreset(item.material);
}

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

    return { ok: errors.length === 0, errors };
}

export function requiredTrimeshIds(template) {
    return [...new Set((template?.pieces || [])
        .map((item) => item.starterId)
        .filter((id) => TRIMESH_IDS.has(id)))];
}
