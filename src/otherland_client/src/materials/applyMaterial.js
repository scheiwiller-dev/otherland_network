/**
 * Apply or reset PBR material configs on a loaded khet mesh.
 * Shared GLB materials are cloned before mutation. Owned maps are disposed
 * on change so GPU memory does not leak. Physics colliders are left alone.
 */
import * as THREE from 'three';
import {
    defaultMaterialConfig,
    normalizeMaterialConfig,
    parseMaterialFromTextures,
    ORIGINAL_PRESET,
    CUSTOM_PRESET,
} from './materialConfig.js';
import { cloneProceduralMaps, isProceduralPreset } from './proceduralTextures.js';
import { applyUvToTexture, measureUvSpan } from './uvMapping.js';
import { textureFromImageBytes } from './imageCompress.js';

function hexColor(value, fallback = 0xffffff) {
    try {
        return new THREE.Color(value || fallback);
    } catch {
        return new THREE.Color(fallback);
    }
}

function cloneOneMaterial(material) {
    if (!material) return new THREE.MeshStandardMaterial();
    if (typeof material.clone === 'function') {
        const cloned = material.clone();
        cloned.userData = { ...(material.userData || {}), otherlandClone: true };
        return cloned;
    }
    return new THREE.MeshStandardMaterial();
}

function ensureStandardMaterial(material) {
    if (material && (material.isMeshStandardMaterial || material.isMeshPhysicalMaterial)) {
        return material;
    }
    const next = new THREE.MeshStandardMaterial({
        color: material?.color ? material.color.clone() : new THREE.Color(0xffffff),
        map: material?.map || null,
        transparent: Boolean(material?.transparent),
        opacity: material?.opacity ?? 1,
        side: material?.side ?? THREE.FrontSide,
    });
    next.userData = { otherlandClone: true, upgradedFrom: material?.type || 'unknown' };
    return next;
}

function snapshotMesh(mesh) {
    if (!mesh?.isMesh || mesh.userData.otherlandOriginalMaterial) return;
    mesh.userData.otherlandOriginalMaterial = mesh.material;
}

/**
 * Snapshot original materials.
 * @param {*} root
 * @returns {*}
 */
export function snapshotOriginalMaterials(root) {
    if (!root) return;
    root.traverse((child) => snapshotMesh(child));
}

function disposeOwnedMaterial(material) {
    if (!material) return;
    const list = Array.isArray(material) ? material : [material];
    for (const entry of list) {
        if (!entry) continue;
        for (const key of ['map', 'bumpMap', 'roughnessMap', 'emissiveMap', 'normalMap']) {
            const texture = entry[key];
            if (texture?.userData?.otherlandOwned) {
                texture.dispose?.();
                entry[key] = null;
            }
        }
        if (entry.userData?.otherlandClone) entry.dispose?.();
    }
}

/**
 * Dispose applied materials.
 * @param {*} root
 * @returns {*}
 */
export function disposeAppliedMaterials(root) {
    if (!root) return;
    root.traverse((child) => {
        if (!child.isMesh) return;
        if (child.userData.otherlandMaterialApplied) {
            disposeOwnedMaterial(child.material);
        }
    });
}

function cloneMeshMaterial(mesh) {
    snapshotMesh(mesh);
    if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((entry) => ensureStandardMaterial(cloneOneMaterial(entry)));
    } else {
        mesh.material = ensureStandardMaterial(cloneOneMaterial(mesh.material));
    }
    mesh.userData.otherlandMaterialApplied = true;
}

function eachMaterial(mesh, fn) {
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of list) {
        if (material) fn(material);
    }
}

function firstMaterial(material) {
    if (!material) return null;
    return Array.isArray(material) ? material[0] || null : material;
}

const ACCENT_NAME_RE = /(glass|canvas|glow|orb|bulb|book|leaf|trim|frame|art-|picture|spine|accent|emissive|holo|screen|door-panel|handle)/i;

/**
 * Return whether accent submesh.
 * @param {*} mesh
 * @returns {boolean}
 */
export function isAccentSubmesh(mesh) {
    if (!mesh?.isMesh) return false;
    if (mesh.userData?.imageCanvas || mesh.userData?.preserveMaterial) return true;
    const material = firstMaterial(mesh.userData?.otherlandOriginalMaterial || mesh.material);
    const names = `${mesh.name || ''} ${material?.name || ''}`;
    if (ACCENT_NAME_RE.test(names)) return true;
    if (material?.transparent && (material.opacity ?? 1) < 0.95) return true;
    const emissive = material?.emissive;
    if (emissive && (material.emissiveIntensity ?? 0) > 0.05 && (emissive.r + emissive.g + emissive.b) > 0.05) {
        return true;
    }
    return false;
}

function shouldPaintMesh(mesh, config) {
    if (!isAccentSubmesh(mesh)) return true;
    const material = firstMaterial(mesh.userData?.otherlandOriginalMaterial || mesh.material);
    const names = `${mesh.name || ''} ${material?.name || ''}`.toLowerCase();
    if (config?.preset === 'glass' && (material?.transparent || names.includes('glass'))) return true;
    if (config?.preset === 'neon' && ((material?.emissiveIntensity ?? 0) > 0.05 || /glow|orb|neon|holo|screen/.test(names))) {
        return true;
    }
    return false;
}

function paintMaterial(material, config, maps, extras) {
    material.color = hexColor(config.tint, 0xffffff);
    if ('roughness' in material) material.roughness = config.roughness;
    if ('metalness' in material) material.metalness = config.metalness;
    material.opacity = config.opacity;
    material.transparent = config.opacity < 1 || config.preset === 'glass';
    material.depthWrite = material.transparent ? false : true;
    if (material.transparent && config.preset === 'glass') {
        material.side = THREE.DoubleSide;
    }
    if ('emissive' in material) {
        material.emissive = hexColor(config.emissive, 0x000000);
        material.emissiveIntensity = config.emissiveIntensity;
    }
    if (maps?.albedo) {
        applyUvToTexture(maps.albedo, config.uv, extras);
        material.map = maps.albedo;
    } else if (config.preset !== ORIGINAL_PRESET) {
        material.map = maps?.albedo || null;
    }
    if (maps?.bump && 'bumpMap' in material) {
        applyUvToTexture(maps.bump, config.uv, extras);
        material.bumpMap = maps.bump;
        material.bumpScale = config.preset === 'glass' ? 0.01 : 0.045;
    }
    if (maps?.bump && 'roughnessMap' in material) {
        material.roughnessMap = maps.bump;
    }
    material.needsUpdate = true;
}

async function resolveMaps(config, albedoBytes) {
    if (config.customImage && albedoBytes) {
        const albedo = await textureFromImageBytes(albedoBytes, config.customImage.mime);
        return { albedo, bump: null };
    }
    if (isProceduralPreset(config.preset)) {
        return cloneProceduralMaps(config.preset);
    }
    return { albedo: null, bump: null };
}

/**
 * Read material state.
 * @param {*} root
 * @param {string} khet
 * @returns {object}
 */
export function readMaterialState(root, khet) {
    const parsed = parseMaterialFromTextures(khet?.textures);
    return {
        config: parsed.config || defaultMaterialConfig(),
        albedo: parsed.albedo,
        applied: Boolean(root?.userData?.otherlandMaterialApplied),
    };
}

/**
 * Apply material config.
 * @param {*} root
 * @param {object} config
 * @param {object} options Fields: albedoBytes, originalSize, scale.
 * @returns {Promise<void>}
 */
export async function applyMaterialConfig(root, config, {
    albedoBytes = null,
    originalSize = [1, 1, 1],
    scale = null,
} = {}) {
    if (!root) return null;
    snapshotOriginalMaterials(root);
    const normalized = normalizeMaterialConfig(config || defaultMaterialConfig());
    const extras = {
        originalSize,
        scale: scale || [root.scale?.x ?? 1, root.scale?.y ?? 1, root.scale?.z ?? 1],
        fitOnce: Boolean(normalized.customImage),
        clamp: Boolean(normalized.customImage),
    };

    if (normalized.preset === ORIGINAL_PRESET && !normalized.customImage && !hasOverrides(normalized)) {
        resetObjectMaterial(root);
        return normalized;
    }

    disposeAppliedMaterials(root);
    const maps = await resolveMaps(normalized, albedoBytes);
    const meshes = [];
    root.traverse((child) => {
        if (child.isMesh && !child.userData?.skipCollider) meshes.push(child);
    });
    const canvasMeshes = meshes.filter((child) => {
        const material = Array.isArray(child.material) ? child.material[0] : child.material;
        return child.userData?.imageCanvas
            || String(child.name || '').toLowerCase() === 'canvas'
            || String(material?.name || '').toLowerCase() === 'canvas';
    });
    const targets = normalized.customImage && canvasMeshes.length
        ? canvasMeshes
        : meshes.filter((child) => shouldPaintMesh(child, normalized));
    targets.forEach((child, index) => {
        cloneMeshMaterial(child);
        const last = index === targets.length - 1;
        const ownedMaps = {
            albedo: maps.albedo ? (last ? maps.albedo : maps.albedo.clone()) : null,
            bump: maps.bump ? (last ? maps.bump : maps.bump.clone()) : null,
        };
        if (ownedMaps.albedo) {
            ownedMaps.albedo.userData.otherlandOwned = true;
            const wrap = normalized.customImage ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
            ownedMaps.albedo.wrapS = wrap;
            ownedMaps.albedo.wrapT = wrap;
        }
        if (ownedMaps.bump) {
            ownedMaps.bump.userData.otherlandOwned = true;
            ownedMaps.bump.colorSpace = THREE.NoColorSpace;
            ownedMaps.bump.wrapS = THREE.RepeatWrapping;
            ownedMaps.bump.wrapT = THREE.RepeatWrapping;
        }
        const meshExtras = { ...extras, uvSpan: measureUvSpan(child) };
        eachMaterial(child, (material) => paintMaterial(material, normalized, ownedMaps, meshExtras));
    });
    root.userData.otherlandMaterialApplied = true;
    root.userData.otherlandMaterialConfig = normalized;
    return normalized;
}

function hasOverrides(config) {
    const base = defaultMaterialConfig();
    return JSON.stringify({ ...config, preset: ORIGINAL_PRESET, customImage: null })
        !== JSON.stringify({ ...base, preset: ORIGINAL_PRESET, customImage: null });
}

/**
 * Reset object material.
 * @param {*} root
 * @returns {*}
 */
export function resetObjectMaterial(root) {
    if (!root) return;
    disposeAppliedMaterials(root);
    root.traverse((child) => {
        if (!child.isMesh) return;
        if (child.userData.otherlandOriginalMaterial) {
            child.material = child.userData.otherlandOriginalMaterial;
        }
        child.userData.otherlandMaterialApplied = false;
    });
    root.userData.otherlandMaterialApplied = false;
    root.userData.otherlandMaterialConfig = defaultMaterialConfig();
}

/**
 * Refresh material uv.
 * @param {*} root
 * @param {string} khet
 * @returns {*}
 */
export function refreshMaterialUv(root, khet) {
    if (!root?.userData?.otherlandMaterialApplied) return;
    const config = normalizeMaterialConfig(root.userData.otherlandMaterialConfig || parseMaterialFromTextures(khet?.textures).config);
    if (!config.uv.autoTile) return;
    const extras = {
        originalSize: khet?.originalSize || [1, 1, 1],
        scale: [root.scale?.x ?? 1, root.scale?.y ?? 1, root.scale?.z ?? 1],
        fitOnce: Boolean(config.customImage),
        clamp: Boolean(config.customImage),
    };
    root.traverse((child) => {
        if (!child.isMesh) return;
        const meshExtras = { ...extras, uvSpan: measureUvSpan(child) };
        eachMaterial(child, (material) => {
            if (material.map) applyUvToTexture(material.map, config.uv, meshExtras);
            if (material.bumpMap) applyUvToTexture(material.bumpMap, config.uv, meshExtras);
            if (material.roughnessMap && material.roughnessMap !== material.bumpMap) {
                applyUvToTexture(material.roughnessMap, config.uv, meshExtras);
            }
        });
    });
}

/**
 * Apply khet materials.
 * @param {*} root
 * @param {string} khet
 * @returns {Promise<*|null>}
 */
export async function applyKhetMaterials(root, khet) {
    if (!root || !khet) return null;
    const parsed = parseMaterialFromTextures(khet.textures);
    if (parsed.config) {
        return applyMaterialConfig(root, parsed.config, {
            albedoBytes: parsed.albedo,
            originalSize: khet.originalSize,
            scale: khet.scale,
        });
    }
    if (parsed.legacy.length) {
        applyLegacyTextures(root, parsed.legacy);
    }
    return null;
}

function applyLegacyTextures(root, legacy) {
    for (const [, blob] of legacy) {
        const bytes = blob instanceof Uint8Array ? blob : null;
        if (!bytes) continue;
        const textureLoader = new THREE.TextureLoader();
        const objectUrl = URL.createObjectURL(new Blob([bytes]));
        const texture = textureLoader.load(objectUrl, () => {
            URL.revokeObjectURL(objectUrl);
        });
        root.traverse((child) => {
            if (child.isMesh && child.material) {
                const material = Array.isArray(child.material) ? child.material[0] : child.material;
                if (material) material.map = texture;
            }
        });
    }
}

export { CUSTOM_PRESET, ORIGINAL_PRESET };
