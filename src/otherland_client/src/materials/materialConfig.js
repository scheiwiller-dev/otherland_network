/**
 * Material config <-> KhetMetadata.textures.
 * Procedural presets store a tiny JSON descriptor only.
 * Custom images live as an optional `albedo` blob.
 */
import { DEFAULT_UV, normalizeUv } from './uvMapping.js';
import { getProceduralPreset, isProceduralPreset } from './proceduralTextures.js';

export const MATERIAL_JSON_NAME = '__otherland_material__.json';
export const MATERIAL_ALBEDO_NAME = 'albedo';
export const MATERIAL_CONFIG_VERSION = 1;

export const ORIGINAL_PRESET = 'original';
export const CUSTOM_PRESET = 'custom';

const TEXTURE_ENCODER = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
const TEXTURE_DECODER = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;

/**
 * Default material config.
 * @returns {object}
 */
export function defaultMaterialConfig() {
    return {
        version: MATERIAL_CONFIG_VERSION,
        preset: ORIGINAL_PRESET,
        tint: '#ffffff',
        roughness: 0.72,
        metalness: 0.04,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
        uv: { ...DEFAULT_UV },
        customImage: null,
    };
}

function clamp(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

function normalizeHex(value, fallback) {
    const text = String(value || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(text)) return text.toLowerCase();
    if (/^[0-9a-fA-F]{6}$/.test(text)) return `#${text.toLowerCase()}`;
    return fallback;
}

/**
 * Normalize material config.
 * @param {object} input
 * @returns {void}
 */
export function normalizeMaterialConfig(input = {}) {
    const base = defaultMaterialConfig();
    const presetRaw = String(input.preset || ORIGINAL_PRESET);
    const preset = presetRaw === CUSTOM_PRESET || isProceduralPreset(presetRaw) || presetRaw === ORIGINAL_PRESET
        ? presetRaw
        : ORIGINAL_PRESET;
    const customImage = input.customImage && typeof input.customImage === 'object'
        ? {
            filename: String(input.customImage.filename || 'image'),
            mime: String(input.customImage.mime || 'image/webp'),
        }
        : null;
    return {
        version: MATERIAL_CONFIG_VERSION,
        preset: customImage && preset === ORIGINAL_PRESET ? CUSTOM_PRESET : preset,
        tint: normalizeHex(input.tint, base.tint),
        roughness: clamp(input.roughness, 0, 1, base.roughness),
        metalness: clamp(input.metalness, 0, 1, base.metalness),
        opacity: clamp(input.opacity, 0.1, 1, base.opacity),
        emissive: normalizeHex(input.emissive, base.emissive),
        emissiveIntensity: clamp(input.emissiveIntensity, 0, 2, base.emissiveIntensity),
        uv: normalizeUv(input.uv || base.uv),
        customImage,
    };
}

/**
 * Config from preset.
 * @param {string} presetId
 * @param {Array} overrides
 * @returns {void}
 */
export function configFromPreset(presetId, overrides = {}) {
    const preset = getProceduralPreset(presetId);
    if (!preset) return normalizeMaterialConfig({ ...overrides, preset: ORIGINAL_PRESET });
    return normalizeMaterialConfig({
        preset: preset.id,
        tint: preset.tint,
        roughness: preset.roughness,
        metalness: preset.metalness,
        opacity: preset.opacity,
        emissive: preset.emissive,
        emissiveIntensity: preset.emissiveIntensity,
        uv: { ...DEFAULT_UV, autoTile: preset.id !== 'glass' && preset.id !== 'neon' },
        customImage: null,
        ...overrides,
        preset: preset.id,
    });
}

/**
 * Bytes from unknown.
 * @param {*} value
 * @returns {*|null}
 */
export function bytesFromUnknown(value) {
    if (value == null) return null;
    if (value instanceof Uint8Array) return value;
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    if (ArrayBuffer.isView(value)) {
        return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    }
    if (typeof value === 'string') {
        if (TEXTURE_ENCODER) return TEXTURE_ENCODER.encode(value);
        return Uint8Array.from(value, (ch) => ch.charCodeAt(0));
    }
    if (Array.isArray(value) && value.every((n) => Number.isFinite(Number(n)))) {
        return Uint8Array.from(value.map((n) => Number(n) & 255));
    }
    if (typeof value === 'object' && typeof value.length === 'number') {
        try {
            return Uint8Array.from(value);
        } catch {
            return null;
        }
    }
    return null;
}

/**
 * Text from bytes.
 * @param {*} value
 * @returns {string}
 */
export function textFromBytes(value) {
    if (typeof value === 'string') return value;
    const bytes = bytesFromUnknown(value);
    if (!bytes) return '';
    if (TEXTURE_DECODER) return TEXTURE_DECODER.decode(bytes);
    return String.fromCharCode(...bytes);
}

/**
 * Json bytes.
 * @param {object} config
 * @returns {*}
 */
export function jsonBytes(config) {
    const text = JSON.stringify(config);
    if (TEXTURE_ENCODER) return TEXTURE_ENCODER.encode(text);
    return Uint8Array.from(text, (ch) => ch.charCodeAt(0));
}

/** Unwrap Candid opt / nested arrays into [[name, blob], ...]. */
export function normalizeTextureList(textures) {
    if (textures == null) return [];
    if (Array.isArray(textures) && textures.length === 1 && Array.isArray(textures[0]) && !isTexturePair(textures[0])) {
        return normalizeTextureList(textures[0]);
    }
    if (!Array.isArray(textures)) return [];
    return textures.filter(isTexturePair).map(([name, blob]) => [String(name), blob]);
}

function isTexturePair(entry) {
    return Array.isArray(entry) && entry.length >= 2 && (typeof entry[0] === 'string' || typeof entry[0] === 'number');
}

/**
 * Return whether material texture name.
 * @param {string} name
 * @returns {boolean}
 */
export function isMaterialTextureName(name) {
    return name === MATERIAL_JSON_NAME || name === MATERIAL_ALBEDO_NAME;
}

/**
 * Parse material from textures.
 * @param {Array} textures
 * @returns {object}
 */
export function parseMaterialFromTextures(textures) {
    const list = normalizeTextureList(textures);
    let config = null;
    let albedo = null;
    const legacy = [];
    for (const [name, blob] of list) {
        if (name === MATERIAL_JSON_NAME) {
            try {
                config = normalizeMaterialConfig(JSON.parse(textFromBytes(blob) || '{}'));
            } catch {
                config = null;
            }
        } else if (name === MATERIAL_ALBEDO_NAME) {
            const bytes = bytesFromUnknown(blob);
            if (bytes && bytes.byteLength > 0) albedo = bytes;
        } else {
            legacy.push([name, blob]);
        }
    }
    if (config && albedo && !config.customImage) {
        config = normalizeMaterialConfig({
            ...config,
            preset: config.preset === ORIGINAL_PRESET ? CUSTOM_PRESET : config.preset,
            customImage: { filename: 'albedo', mime: 'image/webp' },
        });
    }
    return { config, albedo, legacy, textures: list };
}

/**
 * Serialize material to textures.
 * @param {object} config
 * @param {Array} albedoBytes
 * @param {Array} existingTextures
 * @returns {*}
 */
export function serializeMaterialToTextures(config, albedoBytes = null, existingTextures = []) {
    const parsed = parseMaterialFromTextures(existingTextures);
    const next = [];
    const normalized = config ? normalizeMaterialConfig(config) : null;
    const keepCustom = Boolean(normalized?.customImage && albedoBytes && albedoBytes.byteLength);
    if (normalized && (normalized.preset !== ORIGINAL_PRESET || keepCustom || hasStyledOverrides(normalized))) {
        const stored = keepCustom
            ? normalized
            : normalizeMaterialConfig({ ...normalized, customImage: null });
        next.push([MATERIAL_JSON_NAME, jsonBytes(stored)]);
        if (keepCustom) next.push([MATERIAL_ALBEDO_NAME, bytesFromUnknown(albedoBytes)]);
    }
    for (const entry of parsed.legacy) next.push(entry);
    return next;
}

function hasStyledOverrides(config) {
    const base = defaultMaterialConfig();
    return config.tint !== base.tint
        || config.roughness !== base.roughness
        || config.metalness !== base.metalness
        || config.opacity !== base.opacity
        || config.emissive !== base.emissive
        || config.emissiveIntensity !== base.emissiveIntensity
        || config.uv.repeatX !== base.uv.repeatX
        || config.uv.repeatY !== base.uv.repeatY
        || config.uv.offsetX !== base.uv.offsetX
        || config.uv.offsetY !== base.uv.offsetY
        || config.uv.rotation !== base.uv.rotation
        || config.uv.autoTile !== base.uv.autoTile;
}

/**
 * Textures have albedo bytes.
 * @param {Array} textures
 * @returns {boolean}
 */
export function texturesHaveAlbedoBytes(textures) {
    return Boolean(parseMaterialFromTextures(textures).albedo);
}

/** Drop heavy image blobs so localStorage stays small. JSON descriptors stay. */
export function lightweightTextures(textures) {
    const parsed = parseMaterialFromTextures(textures);
    if (!parsed.config && parsed.legacy.length === 0) {
        return parsed.textures
            .filter(([name]) => name === MATERIAL_JSON_NAME)
            .map(([name, blob]) => [name, typeof blob === 'string' ? blob : textFromBytes(blob)]);
    }
    const next = [];
    if (parsed.config) {
        next.push([MATERIAL_JSON_NAME, JSON.stringify(parsed.config)]);
        if (parsed.config.customImage || parsed.albedo) {
            next.push([MATERIAL_ALBEDO_NAME, null]);
        }
    }
    for (const [name] of parsed.legacy) {
        next.push([name, null]);
    }
    return next;
}

/**
 * Restore textures from cache.
 * @param {Array} metadataTextures
 * @param {Array} cachedTextures
 * @returns {*}
 */
export function restoreTexturesFromCache(metadataTextures, cachedTextures) {
    const meta = parseMaterialFromTextures(metadataTextures);
    const cached = parseMaterialFromTextures(cachedTextures);
    const config = meta.config || cached.config;
    const albedo = meta.albedo || cached.albedo;
    const legacy = [];
    const legacyNames = new Set();
    for (const [name, blob] of [...meta.legacy, ...cached.legacy]) {
        if (legacyNames.has(name)) continue;
        const bytes = bytesFromUnknown(blob);
        if (bytes && bytes.byteLength) {
            legacy.push([name, bytes]);
            legacyNames.add(name);
        }
    }
    if (!config && legacy.length === 0 && !albedo) {
        return normalizeTextureList(cachedTextures).length
            ? normalizeTextureList(cachedTextures)
            : normalizeTextureList(metadataTextures);
    }
    return serializeMaterialToTextures(config, albedo, legacy);
}

/**
 * Treehouse metadata from khet.
 * @param {string} khet
 * @returns {*}
 */
export function treehouseMetadataFromKhet(khet) {
    const metadata = { ...(khet || {}) };
    delete metadata.gltfData;
    metadata.textures = lightweightTextures(khet?.textures);
    return metadata;
}

/**
 * Clone material snapshot.
 * @param {object} config
 * @param {*} albedo
 * @returns {object}
 */
export function cloneMaterialSnapshot(config, albedo) {
    return {
        config: config ? normalizeMaterialConfig(config) : defaultMaterialConfig(),
        albedo: albedo ? bytesFromUnknown(albedo) : null,
    };
}

/**
 * Material snapshots equal.
 * @param {*} a
 * @param {*} b
 * @returns {boolean}
 */
export function materialSnapshotsEqual(a, b) {
    if (!a || !b) return false;
    return JSON.stringify(a.config) === JSON.stringify(b.config)
        && sameBytes(a.albedo, b.albedo);
}

function sameBytes(a, b) {
    if (!a && !b) return true;
    if (!a || !b || a.byteLength !== b.byteLength) return false;
    for (let i = 0; i < a.byteLength; i += 1) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

/** Candid Blob values must be Uint8Array. JSON descriptors are encoded as bytes. */
export function normalizeTexturesForCanister(textures) {
    return normalizeTextureList(textures)
        .map(([name, blob]) => {
            const bytes = name === MATERIAL_JSON_NAME
                ? (bytesFromUnknown(blob) || jsonBytes(normalizeMaterialConfig({})))
                : bytesFromUnknown(blob);
            return bytes && bytes.byteLength ? [name, bytes] : null;
        })
        .filter(Boolean);
}

/**
 * Serialize textures for peer.
 * @param {Array} textures
 * @returns {Array}
 */
export function serializeTexturesForPeer(textures) {
    return normalizeTextureList(textures).map(([name, blob]) => {
        if (blob == null) return [name, null];
        if (name === MATERIAL_JSON_NAME) return [name, textFromBytes(blob)];
        const bytes = bytesFromUnknown(blob);
        return [name, bytes ? Array.from(bytes) : null];
    });
}

/**
 * Restore textures from peer.
 * @param {Array} textures
 * @returns {Array}
 */
export function restoreTexturesFromPeer(textures) {
    return normalizeTextureList(textures).map(([name, blob]) => {
        if (blob == null) return [name, null];
        if (name === MATERIAL_JSON_NAME) return [name, typeof blob === 'string' ? blob : textFromBytes(blob)];
        return [name, bytesFromUnknown(blob)];
    });
}
