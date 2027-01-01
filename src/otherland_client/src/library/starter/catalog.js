/**
 * Built-in Starter Kit catalogue.
 * Items stay metadata-only until a generator builds a Three.js group on demand.
 */
import {
    generateArchway,
    generateCeilingLight,
    generateCeilingSlab,
    generateCornerPillar,
    generateFloorSlab,
    generateFloorTile,
    generateGlassWall,
    generateHalfWall,
    generateLowRiseRamp,
    generateLowRiseStairs,
    generateOverheadBeam,
    generateRaisedPlatform,
    generateRailing,
    generateSkylightPanel,
    generateSlopedRoof,
    generateSolidWall,
    generateStraightStairs,
    generateWalkableRamp,
    generateWallDoorway,
    generateWallWindow,
} from './architecture.js';
import {
    generateBench,
    generateBookshelf,
    generateChair,
    generateConsole,
    generateCrate,
    generateDesk,
    generateLampPost,
    generateLantern,
    generateWallSwitch,
    generateLargeRug,
    generatePedestal,
    generatePictureFrame,
    generatePottedPlant,
    generateRug,
    generateSculpture,
    generateSofa,
    generateTable,
} from './furniture.js';
import {
    generateBoulder,
    generateBush,
    generateTree,
} from './nature.js';
import {
    generateCone,
    generateCube,
    generateCylinder,
    generatePlank,
    generateSphere,
    generateTorus,
    generateWedge,
} from './primitives.js';

export const STARTER_ALL_CATEGORIES = 'all';

export const STARTER_CATEGORIES = [
    { id: STARTER_ALL_CATEGORIES, label: 'All' },
    { id: 'floors', label: 'Floors & Stairs' },
    { id: 'walls', label: 'Walls & Openings' },
    { id: 'roofs', label: 'Roofs' },
    { id: 'primitives', label: 'Primitives' },
    { id: 'furniture', label: 'Furniture & Props' },
    { id: 'nature', label: 'Nature' },
];

function item({
    id,
    name,
    category,
    tags,
    dimensions,
    colliderMode,
    generate,
}) {
    return {
        id,
        name,
        category,
        tags,
        dimensions,
        colliderMode,
        generate,
    };
}

export const STARTER_ITEMS = [
    item({
        id: 'floor-tile-4x4',
        name: 'Floor Tile',
        category: 'floors',
        tags: ['floor', 'tile', '4m', 'grid'],
        dimensions: '4 × 4 × 0.1 m',
        colliderMode: 'box',
        generate: generateFloorTile,
    }),
    item({
        id: 'floor-slab-8x8',
        name: 'Large Floor Slab',
        category: 'floors',
        tags: ['floor', 'slab', '8m'],
        dimensions: '8 × 8 × 0.15 m',
        colliderMode: 'box',
        generate: generateFloorSlab,
    }),
    item({
        id: 'raised-platform-4x4',
        name: 'Raised Platform',
        category: 'floors',
        tags: ['floor', 'platform', 'step'],
        dimensions: '4 × 4 × 0.5 m',
        colliderMode: 'box',
        generate: generateRaisedPlatform,
    }),
    item({
        id: 'walkable-ramp',
        name: 'Walkable Ramp',
        category: 'floors',
        tags: ['ramp', 'slope', 'walkable'],
        dimensions: '2 × 1 × 4 m',
        colliderMode: 'trimesh',
        generate: generateWalkableRamp,
    }),
    item({
        id: 'straight-stairs',
        name: 'Straight Stairs',
        category: 'floors',
        tags: ['stairs', 'steps', 'walkable'],
        dimensions: '2 × 3 × 4 m',
        colliderMode: 'trimesh',
        generate: generateStraightStairs,
    }),
    item({
        id: 'low-rise-stairs',
        name: 'Low-Rise Stairs',
        category: 'floors',
        tags: ['stairs', 'steps', 'walkable', 'platform'],
        dimensions: '2 × 0.5 × 1.6 m',
        colliderMode: 'trimesh',
        generate: generateLowRiseStairs,
    }),
    item({
        id: 'low-rise-ramp',
        name: 'Low-Rise Ramp',
        category: 'floors',
        tags: ['ramp', 'slope', 'walkable', 'platform'],
        dimensions: '2 × 0.5 × 2 m',
        colliderMode: 'trimesh',
        generate: generateLowRiseRamp,
    }),
    item({
        id: 'solid-wall-4x3',
        name: 'Solid Wall',
        category: 'walls',
        tags: ['wall', 'solid', '4m'],
        dimensions: '4 × 3 × 0.25 m',
        colliderMode: 'box',
        generate: generateSolidWall,
    }),
    item({
        id: 'half-wall-4x1.2',
        name: 'Half Wall',
        category: 'walls',
        tags: ['wall', 'partition', 'half'],
        dimensions: '4 × 1.2 × 0.25 m',
        colliderMode: 'box',
        generate: generateHalfWall,
    }),
    item({
        id: 'wall-doorway-4x3',
        name: 'Wall with Doorway',
        category: 'walls',
        tags: ['wall', 'door', 'doorway', 'opening'],
        dimensions: '4 × 3 × 0.25 m',
        colliderMode: 'trimesh',
        generate: generateWallDoorway,
    }),
    item({
        id: 'wall-window-4x3',
        name: 'Wall with Window',
        category: 'walls',
        tags: ['wall', 'window', 'glass'],
        dimensions: '4 × 3 × 0.25 m',
        colliderMode: 'trimesh',
        generate: generateWallWindow,
    }),
    item({
        id: 'glass-wall-4x3',
        name: 'Glass Wall',
        category: 'walls',
        tags: ['wall', 'glass', 'transparent'],
        dimensions: '4 × 3 × 0.1 m',
        colliderMode: 'box',
        generate: generateGlassWall,
    }),
    item({
        id: 'corner-pillar',
        name: 'Corner Pillar',
        category: 'walls',
        tags: ['column', 'pillar', 'post'],
        dimensions: '0.4 × 3 × 0.4 m',
        colliderMode: 'box',
        generate: generateCornerPillar,
    }),
    item({
        id: 'archway-4x3',
        name: 'Archway',
        category: 'walls',
        tags: ['arch', 'archway', 'opening'],
        dimensions: '4 × 3 × 0.4 m',
        colliderMode: 'trimesh',
        generate: generateArchway,
    }),
    item({
        id: 'railing-4x1',
        name: 'Railing',
        category: 'walls',
        tags: ['railing', 'balustrade', 'rail'],
        dimensions: '4 × 1 × 0.15 m',
        colliderMode: 'trimesh',
        generate: generateRailing,
    }),
    item({
        id: 'ceiling-slab-4x4',
        name: 'Ceiling Slab',
        category: 'roofs',
        tags: ['ceiling', 'slab', 'roof'],
        dimensions: '4 × 4 × 0.2 m',
        colliderMode: 'box',
        generate: generateCeilingSlab,
    }),
    item({
        id: 'sloped-roof-4x4',
        name: 'Sloped Roof Segment',
        category: 'roofs',
        tags: ['roof', 'slope', 'gable'],
        dimensions: '4 × 1.5 × 4 m',
        colliderMode: 'trimesh',
        generate: generateSlopedRoof,
    }),
    item({
        id: 'overhead-beam-4',
        name: 'Overhead Beam',
        category: 'roofs',
        tags: ['beam', 'joist', 'ceiling'],
        dimensions: '4 × 0.25 × 0.25 m',
        colliderMode: 'box',
        generate: generateOverheadBeam,
    }),
    item({
        id: 'ceiling-light',
        name: 'Ceiling Light',
        category: 'roofs',
        tags: ['light', 'ceiling', 'lamp'],
        dimensions: '0.44 × 0.1 × 0.44 m',
        colliderMode: 'none',
        generate: generateCeilingLight,
    }),
    item({
        id: 'skylight-panel-4x4',
        name: 'Skylight Panel',
        category: 'roofs',
        tags: ['ceiling', 'skylight', 'glass'],
        dimensions: '4 × 0.16 × 4 m',
        colliderMode: 'box',
        generate: generateSkylightPanel,
    }),
    item({
        id: 'primitive-cube',
        name: 'Cube',
        category: 'primitives',
        tags: ['cube', 'box', '1m'],
        dimensions: '1 × 1 × 1 m',
        colliderMode: 'box',
        generate: generateCube,
    }),
    item({
        id: 'primitive-plank',
        name: 'Plank',
        category: 'primitives',
        tags: ['plank', 'beam', 'board'],
        dimensions: '2 × 0.2 × 0.5 m',
        colliderMode: 'box',
        generate: generatePlank,
    }),
    item({
        id: 'primitive-cylinder',
        name: 'Cylinder',
        category: 'primitives',
        tags: ['cylinder', 'column'],
        dimensions: '1 × 1 × 1 m',
        colliderMode: 'box',
        generate: generateCylinder,
    }),
    item({
        id: 'primitive-sphere',
        name: 'Sphere',
        category: 'primitives',
        tags: ['sphere', 'ball'],
        dimensions: '1 × 1 × 1 m',
        colliderMode: 'sphere',
        generate: generateSphere,
    }),
    item({
        id: 'primitive-cone',
        name: 'Cone',
        category: 'primitives',
        tags: ['cone'],
        dimensions: '1 × 1 × 1 m',
        colliderMode: 'trimesh',
        generate: generateCone,
    }),
    item({
        id: 'primitive-torus',
        name: 'Torus',
        category: 'primitives',
        tags: ['torus', 'ring'],
        dimensions: '1 × 0.2 × 1 m',
        colliderMode: 'trimesh',
        generate: generateTorus,
    }),
    item({
        id: 'primitive-wedge',
        name: 'Wedge',
        category: 'primitives',
        tags: ['wedge', 'ramp'],
        dimensions: '1 × 1 × 1 m',
        colliderMode: 'trimesh',
        generate: generateWedge,
    }),
    item({
        id: 'furniture-table',
        name: 'Table',
        category: 'furniture',
        tags: ['table', 'furniture'],
        dimensions: '1.6 × 0.8 × 0.9 m',
        colliderMode: 'box',
        generate: generateTable,
    }),
    item({
        id: 'furniture-desk',
        name: 'Desk',
        category: 'furniture',
        tags: ['desk', 'furniture', 'office'],
        dimensions: '1.4 × 0.8 × 0.7 m',
        colliderMode: 'box',
        generate: generateDesk,
    }),
    item({
        id: 'furniture-chair',
        name: 'Chair',
        category: 'furniture',
        tags: ['chair', 'seat', 'furniture'],
        dimensions: '0.46 × 1.0 × 0.46 m',
        colliderMode: 'box',
        generate: generateChair,
    }),
    item({
        id: 'furniture-bench',
        name: 'Bench',
        category: 'furniture',
        tags: ['bench', 'seat', 'furniture'],
        dimensions: '1.6 × 0.5 × 0.42 m',
        colliderMode: 'box',
        generate: generateBench,
    }),
    item({
        id: 'furniture-sofa',
        name: 'Sofa',
        category: 'furniture',
        tags: ['sofa', 'couch', 'furniture'],
        dimensions: '2 × 1.0 × 0.9 m',
        colliderMode: 'box',
        generate: generateSofa,
    }),
    item({
        id: 'furniture-bookshelf',
        name: 'Bookshelf',
        category: 'furniture',
        tags: ['bookshelf', 'shelf', 'furniture'],
        dimensions: '1 × 2 × 0.4 m',
        colliderMode: 'box',
        generate: generateBookshelf,
    }),
    item({
        id: 'furniture-pedestal',
        name: 'Display Pedestal',
        category: 'furniture',
        tags: ['pedestal', 'plinth', 'display'],
        dimensions: '0.7 × 1.08 × 0.7 m',
        colliderMode: 'box',
        generate: generatePedestal,
    }),
    item({
        id: 'furniture-picture-frame',
        name: 'Picture Frame',
        category: 'furniture',
        tags: ['frame', 'art', 'canvas', 'picture'],
        dimensions: '1.2 × 0.9 × 0.06 m',
        colliderMode: 'box',
        generate: generatePictureFrame,
    }),
    item({
        id: 'furniture-picture-grove',
        name: 'Grove Painting',
        category: 'furniture',
        tags: ['frame', 'art', 'canvas', 'picture'],
        dimensions: '1.2 × 0.9 × 0.06 m',
        colliderMode: 'box',
        generate: () => generatePictureFrame('grove'),
    }),
    item({
        id: 'furniture-picture-tide',
        name: 'Tide Painting',
        category: 'furniture',
        tags: ['frame', 'art', 'canvas', 'picture'],
        dimensions: '1.2 × 0.9 × 0.06 m',
        colliderMode: 'box',
        generate: () => generatePictureFrame('tide'),
    }),
    item({
        id: 'furniture-picture-ember',
        name: 'Ember Painting',
        category: 'furniture',
        tags: ['frame', 'art', 'canvas', 'picture'],
        dimensions: '1.2 × 0.9 × 0.06 m',
        colliderMode: 'box',
        generate: () => generatePictureFrame('ember'),
    }),
    item({
        id: 'furniture-picture-violet',
        name: 'Violet Painting',
        category: 'furniture',
        tags: ['frame', 'art', 'canvas', 'picture'],
        dimensions: '1.2 × 0.9 × 0.06 m',
        colliderMode: 'box',
        generate: () => generatePictureFrame('violet'),
    }),
    item({
        id: 'furniture-picture-slate',
        name: 'Slate Painting',
        category: 'furniture',
        tags: ['frame', 'art', 'canvas', 'picture'],
        dimensions: '1.2 × 0.9 × 0.06 m',
        colliderMode: 'box',
        generate: () => generatePictureFrame('slate'),
    }),
    item({
        id: 'furniture-rug',
        name: 'Rug',
        category: 'furniture',
        tags: ['rug', 'carpet'],
        dimensions: '2.5 × 0.03 × 1.6 m',
        colliderMode: 'none',
        generate: generateRug,
    }),
    item({
        id: 'furniture-rug-large',
        name: 'Large Rug',
        category: 'furniture',
        tags: ['rug', 'carpet'],
        dimensions: '3.4 × 0.04 × 2.4 m',
        colliderMode: 'none',
        generate: generateLargeRug,
    }),
    item({
        id: 'furniture-wall-switch',
        name: 'Wall Light Switch',
        category: 'furniture',
        tags: ['switch', 'light', 'wall', 'panel'],
        dimensions: '0.12 × 0.18 × 0.06 m',
        colliderMode: 'box',
        generate: generateWallSwitch,
    }),
    item({
        id: 'furniture-lamp-post',
        name: 'Lamp Post',
        category: 'furniture',
        tags: ['lamp', 'light', 'orb', 'glow'],
        dimensions: '0.36 × 2.5 × 0.36 m',
        colliderMode: 'box',
        generate: generateLampPost,
    }),
    item({
        id: 'furniture-lantern',
        name: 'Lantern',
        category: 'furniture',
        tags: ['lantern', 'light', 'glow'],
        dimensions: '0.28 × 1.7 × 0.28 m',
        colliderMode: 'box',
        generate: generateLantern,
    }),
    item({
        id: 'furniture-sculpture-stack',
        name: 'Stacked Sculpture',
        category: 'furniture',
        tags: ['sculpture', 'art', 'display'],
        dimensions: '0.36 × 0.62 × 0.36 m',
        colliderMode: 'box',
        generate: () => generateSculpture('stack'),
    }),
    item({
        id: 'furniture-sculpture-orb',
        name: 'Orb Sculpture',
        category: 'furniture',
        tags: ['sculpture', 'art', 'display'],
        dimensions: '0.44 × 0.52 × 0.44 m',
        colliderMode: 'box',
        generate: () => generateSculpture('orb'),
    }),
    item({
        id: 'furniture-sculpture-twist',
        name: 'Twist Sculpture',
        category: 'furniture',
        tags: ['sculpture', 'art', 'display'],
        dimensions: '0.34 × 0.83 × 0.28 m',
        colliderMode: 'box',
        generate: () => generateSculpture('twist'),
    }),
    item({
        id: 'furniture-sculpture-arch',
        name: 'Arch Sculpture',
        category: 'furniture',
        tags: ['sculpture', 'art', 'display'],
        dimensions: '0.44 × 0.65 × 0.14 m',
        colliderMode: 'box',
        generate: () => generateSculpture('arch'),
    }),
    item({
        id: 'furniture-console',
        name: 'Holo Console',
        category: 'furniture',
        tags: ['console', 'monitor', 'screen', 'sci-fi'],
        dimensions: '0.84 × 0.83 × 0.18 m',
        colliderMode: 'box',
        generate: generateConsole,
    }),
    item({
        id: 'furniture-crate',
        name: 'Crate',
        category: 'furniture',
        tags: ['crate', 'box', 'prop'],
        dimensions: '0.84 × 0.8 × 0.84 m',
        colliderMode: 'box',
        generate: generateCrate,
    }),
    item({
        id: 'furniture-potted-plant',
        name: 'Potted Plant',
        category: 'furniture',
        tags: ['plant', 'pot', 'prop'],
        dimensions: '0.5 × 0.95 × 0.5 m',
        colliderMode: 'box',
        generate: generatePottedPlant,
    }),
    item({
        id: 'nature-tree',
        name: 'Low-Poly Tree',
        category: 'nature',
        tags: ['tree', 'nature', 'plant'],
        dimensions: '1.9 × 3.4 × 1.9 m',
        colliderMode: 'trimesh',
        generate: generateTree,
    }),
    item({
        id: 'nature-boulder',
        name: 'Boulder',
        category: 'nature',
        tags: ['rock', 'boulder', 'nature'],
        dimensions: '1.2 × 1.1 × 1.2 m',
        colliderMode: 'trimesh',
        generate: generateBoulder,
    }),
    item({
        id: 'nature-bush',
        name: 'Bush',
        category: 'nature',
        tags: ['bush', 'hedge', 'nature'],
        dimensions: '1.1 × 0.8 × 1.0 m',
        colliderMode: 'trimesh',
        generate: generateBush,
    }),
];

const ITEMS_BY_ID = new Map(STARTER_ITEMS.map((entry) => [entry.id, entry]));

/**
 * Return starter item.
 * @param {string} id
 * @returns {*}
 */
export function getStarterItem(id) {
    return ITEMS_BY_ID.get(id) || null;
}

/**
 * List starter items.
 * @returns {*}
 */
export function listStarterItems() {
    return STARTER_ITEMS.slice();
}

/**
 * Starter category label.
 * @param {string} categoryId
 * @returns {*}
 */
export function starterCategoryLabel(categoryId) {
    const match = STARTER_CATEGORIES.find((category) => category.id === categoryId);
    return match ? match.label : categoryId;
}

/**
 * Filter starter items.
 * @param {Array} items
 * @param {object} options Fields: query, category.
 * @returns {void}
 */
export function filterStarterItems(items = STARTER_ITEMS, { query = '', category = STARTER_ALL_CATEGORIES } = {}) {
    const needle = String(query || '').trim().toLowerCase();
    const categoryFilter = !category || category === STARTER_ALL_CATEGORIES ? null : category;
    return (items || []).filter((entry) => {
        if (!entry) return false;
        if (categoryFilter && entry.category !== categoryFilter) return false;
        if (!needle) return true;
        const haystack = [entry.name, entry.id, entry.category, entry.dimensions, ...(entry.tags || [])]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
        return haystack.includes(needle);
    });
}

/**
 * Build starter object.
 * @param {string} id
 * @returns {*|null}
 */
export function buildStarterObject(id) {
    const entry = getStarterItem(id);
    if (!entry) return null;
    return entry.generate();
}
