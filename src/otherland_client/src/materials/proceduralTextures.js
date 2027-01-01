/**
 * Seamlessly tileable procedural PBR maps.
 * Pixel buffers are generated once and cached; each object clones a texture
 * so UV repeat/offset stay independent.
 */
import * as THREE from 'three';

export const PROCEDURAL_TEXTURE_SIZE = 256;

export const PROCEDURAL_PRESET_IDS = [
    'wood',
    'concrete',
    'brick',
    'stone-tile',
    'marble',
    'grass',
    'sand',
    'brushed-metal',
    'dark-slate',
    'carpet',
    'glass',
    'neon',
];

export const PROCEDURAL_PRESETS = {
    wood: {
        id: 'wood',
        label: 'Wood Planks',
        roughness: 0.68,
        metalness: 0.04,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
        tint: '#c4a574',
    },
    concrete: {
        id: 'concrete',
        label: 'Concrete',
        roughness: 0.86,
        metalness: 0.02,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
        tint: '#b7b3ad',
    },
    brick: {
        id: 'brick',
        label: 'Brick',
        roughness: 0.82,
        metalness: 0.03,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
        tint: '#b56a4c',
    },
    'stone-tile': {
        id: 'stone-tile',
        label: 'Stone Tile',
        roughness: 0.74,
        metalness: 0.05,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
        tint: '#9aa0a6',
    },
    marble: {
        id: 'marble',
        label: 'Marble / Checkerboard',
        roughness: 0.28,
        metalness: 0.06,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
        tint: '#ece7df',
    },
    grass: {
        id: 'grass',
        label: 'Grass',
        roughness: 0.9,
        metalness: 0.0,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
        tint: '#4f7a4a',
    },
    sand: {
        id: 'sand',
        label: 'Sand',
        roughness: 0.92,
        metalness: 0.0,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
        tint: '#d2be8a',
    },
    'brushed-metal': {
        id: 'brushed-metal',
        label: 'Brushed Metal',
        roughness: 0.34,
        metalness: 0.82,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
        tint: '#c5c8cc',
    },
    'dark-slate': {
        id: 'dark-slate',
        label: 'Dark Slate',
        roughness: 0.7,
        metalness: 0.08,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
        tint: '#3d444c',
    },
    carpet: {
        id: 'carpet',
        label: 'Carpet / Fabric',
        roughness: 0.94,
        metalness: 0.0,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
        tint: '#8b3a3a',
    },
    glass: {
        id: 'glass',
        label: 'Translucent Glass',
        roughness: 0.08,
        metalness: 0.12,
        opacity: 0.32,
        emissive: '#000000',
        emissiveIntensity: 0,
        tint: '#a8d4e6',
    },
    neon: {
        id: 'neon',
        label: 'Emissive Neon Glow',
        roughness: 0.28,
        metalness: 0.1,
        opacity: 1,
        emissive: '#39f3ff',
        emissiveIntensity: 1.35,
        tint: '#d8ffff',
    },
};

const mapCache = new Map();

function wrap(value, size) {
    return ((value % size) + size) % size;
}

function hash2(x, y, seed) {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
}

function fade(t) {
    return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

/** Tileable value noise in [0, 1]. Period equals `period` pixels. */
export function tileableNoise(x, y, period, seed = 1) {
    const px = wrap(x, period);
    const py = wrap(y, period);
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const x1 = wrap(x0 + 1, period);
    const y1 = wrap(y0 + 1, period);
    const sx = fade(px - x0);
    const sy = fade(py - y0);
    const n00 = hash2(x0, y0, seed);
    const n10 = hash2(x1, y0, seed);
    const n01 = hash2(x0, y1, seed);
    const n11 = hash2(x1, y1, seed);
    return lerp(lerp(n00, n10, sx), lerp(n01, n11, sx), sy);
}

function fbm(x, y, period, seed, octaves = 4) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i += 1) {
        sum += tileableNoise(x * freq, y * freq, period * freq, seed + i * 19) * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2;
    }
    return sum / norm;
}

function clampByte(value) {
    return Math.max(0, Math.min(255, Math.round(value)));
}

function setPixel(data, size, x, y, r, g, b, a = 255) {
    const i = (wrap(y, size) * size + wrap(x, size)) * 4;
    data[i] = clampByte(r);
    data[i + 1] = clampByte(g);
    data[i + 2] = clampByte(b);
    data[i + 3] = clampByte(a);
}

function fillPreset(presetId, size) {
    const albedo = new Uint8ClampedArray(size * size * 4);
    const bump = new Uint8ClampedArray(size * size * 4);

    for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
            const n = fbm(x / 16, y / 16, size / 16, 11);
            const n2 = fbm(x / 8, y / 8, size / 8, 29);
            let r = 180;
            let g = 180;
            let b = 180;
            let h = 128;

            if (presetId === 'wood') {
                const plankH = size / 8;
                const plank = Math.floor(y / plankH);
                const localY = y - plank * plankH;
                const gap = localY < 2 || localY > plankH - 2;
                const grain = fbm(x / 6, y / 28, size / 6, 7 + plank);
                const tone = 0.72 + hash2(plank, 3, 4) * 0.22;
                r = gap ? 62 : (168 + grain * 50) * tone;
                g = gap ? 40 : (118 + grain * 36) * tone;
                b = gap ? 24 : (68 + grain * 20) * tone;
                h = gap ? 40 : 110 + grain * 80;
            } else if (presetId === 'concrete') {
                const speck = hash2(x, y, 3);
                const shade = 150 + n * 40 + (speck > 0.92 ? -28 : 0);
                r = shade;
                g = shade - 2;
                b = shade - 6;
                h = 90 + n2 * 70;
            } else if (presetId === 'brick') {
                const bw = size / 4;
                const bh = size / 8;
                const row = Math.floor(y / bh);
                const ox = (row % 2) * (bw / 2);
                const lx = wrap(x + ox, size) % bw;
                const ly = y % bh;
                const mortar = lx < 3 || ly < 3;
                const brickTone = 0.82 + hash2(Math.floor((x + ox) / bw), row, 8) * 0.28;
                r = mortar ? 168 : 168 * brickTone;
                g = mortar ? 160 : 86 * brickTone;
                b = mortar ? 150 : 62 * brickTone;
                h = mortar ? 70 : 140 + n * 40;
            } else if (presetId === 'stone-tile') {
                const tw = size / 4;
                const lx = x % tw;
                const ly = y % tw;
                const grout = lx < 3 || ly < 3;
                const tile = 0.86 + hash2(Math.floor(x / tw), Math.floor(y / tw), 5) * 0.2;
                const shade = grout ? 118 : (150 + n * 30) * tile;
                r = shade;
                g = shade + 2;
                b = shade + 6;
                h = grout ? 60 : 130 + n2 * 50;
            } else if (presetId === 'marble') {
                const cell = size / 4;
                const checker = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0;
                const vein = Math.abs(Math.sin((x + y * 0.35) * Math.PI * 2 / size * 3 + n * 4));
                const base = checker ? 228 : 42;
                r = base - vein * 28;
                g = base - vein * 24;
                b = checker ? base - vein * 18 : base + 6;
                h = 150 + vein * 40;
            } else if (presetId === 'grass') {
                r = 48 + n * 40;
                g = 92 + n2 * 70;
                b = 36 + n * 18;
                h = 80 + n2 * 90;
            } else if (presetId === 'sand') {
                const grain = hash2(x, y, 12);
                r = 196 + n * 28 + grain * 10;
                g = 172 + n * 22 + grain * 8;
                b = 118 + n * 16;
                h = 100 + grain * 50;
            } else if (presetId === 'brushed-metal') {
                const streak = fbm(x / 3, y / 40, size / 3, 17);
                const shade = 168 + streak * 50;
                r = shade;
                g = shade + 2;
                b = shade + 4;
                h = 140 + streak * 40;
            } else if (presetId === 'dark-slate') {
                const layer = Math.sin((y / size) * Math.PI * 8 + n * 2) * 8;
                const shade = 52 + n * 28 + layer;
                r = shade;
                g = shade + 4;
                b = shade + 8;
                h = 90 + n2 * 60;
            } else if (presetId === 'carpet') {
                const weave = ((x >> 1) + (y >> 1)) % 2;
                const shade = 0.86 + n * 0.18 + weave * 0.06;
                r = 150 * shade;
                g = 58 * shade;
                b = 58 * shade;
                h = 110 + weave * 30 + n2 * 20;
            } else if (presetId === 'glass') {
                const frost = n * 18;
                r = 168 + frost;
                g = 206 + frost;
                b = 220 + frost;
                h = 120 + n2 * 20;
            } else if (presetId === 'neon') {
                const gx = x % (size / 4);
                const gy = y % (size / 4);
                const line = gx < 6 || gy < 6;
                r = line ? 80 : 18;
                g = line ? 240 : 40;
                b = line ? 255 : 48;
                h = line ? 220 : 80;
            }

            setPixel(albedo, size, x, y, r, g, b, presetId === 'glass' ? 210 : 255);
            setPixel(bump, size, x, y, h, h, h, 255);
        }
    }

    return { albedo, bump, size };
}

function pixelsToTexture(pixels, size) {
    const canvas = createCanvas(size);
    if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
            const image = ctx.createImageData(size, size);
            image.data.set(pixels);
            ctx.putImageData(image, 0, 0);
            const texture = new THREE.CanvasTexture(canvas);
            configureMap(texture);
            return texture;
        }
    }
    const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
    configureMap(texture);
    texture.needsUpdate = true;
    return texture;
}

function createCanvas(size) {
    if (typeof OffscreenCanvas !== 'undefined') {
        try {
            return new OffscreenCanvas(size, size);
        } catch {
            /* fall through */
        }
    }
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        return canvas;
    }
    return null;
}

function configureMap(texture) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    texture.userData.otherlandShared = true;
}

/**
 * Return whether procedural preset.
 * @param {string} id
 * @returns {boolean}
 */
export function isProceduralPreset(id) {
    return Boolean(id && PROCEDURAL_PRESETS[id]);
}

/**
 * Return procedural preset.
 * @param {string} id
 * @returns {*}
 */
export function getProceduralPreset(id) {
    return PROCEDURAL_PRESETS[id] || null;
}

/**
 * List procedural presets.
 * @returns {*}
 */
export function listProceduralPresets() {
    return PROCEDURAL_PRESET_IDS.map((id) => PROCEDURAL_PRESETS[id]);
}

/** Cached source maps for a preset. Call cloneProceduralMaps() before UV edits. */
export function getProceduralMaps(presetId, size = PROCEDURAL_TEXTURE_SIZE) {
    if (!isProceduralPreset(presetId)) return null;
    const key = `${presetId}:${size}`;
    if (mapCache.has(key)) return mapCache.get(key);
    const pixels = fillPreset(presetId, size);
    const maps = {
        albedo: pixelsToTexture(pixels.albedo, size),
        bump: pixelsToTexture(pixels.bump, size),
        size,
        presetId,
    };
    maps.bump.colorSpace = THREE.NoColorSpace;
    mapCache.set(key, maps);
    return maps;
}

/**
 * Clone procedural maps.
 * @param {string} presetId
 * @param {number} size
 * @returns {object}
 */
export function cloneProceduralMaps(presetId, size = PROCEDURAL_TEXTURE_SIZE) {
    const source = getProceduralMaps(presetId, size);
    if (!source) return null;
    const albedo = source.albedo.clone();
    const bump = source.bump.clone();
    configureMap(albedo);
    configureMap(bump);
    bump.colorSpace = THREE.NoColorSpace;
    albedo.userData.otherlandShared = false;
    bump.userData.otherlandShared = false;
    albedo.userData.otherlandOwned = true;
    bump.userData.otherlandOwned = true;
    return { albedo, bump };
}

/**
 * Generate procedural pixels.
 * @param {string} presetId
 * @param {number} size
 * @returns {*|null}
 */
export function generateProceduralPixels(presetId, size = PROCEDURAL_TEXTURE_SIZE) {
    if (!isProceduralPreset(presetId)) return null;
    return fillPreset(presetId, size);
}

/**
 * Clear procedural texture cache.
 * @returns {void}
 */
export function clearProceduralTextureCache() {
    for (const maps of mapCache.values()) {
        maps.albedo?.dispose?.();
        maps.bump?.dispose?.();
    }
    mapCache.clear();
}

/**
 * Procedural cache size.
 * @returns {*}
 */
export function proceduralCacheSize() {
    return mapCache.size;
}
