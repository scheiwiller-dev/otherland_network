/**
 * Convert popular 3D files to binary GLB for Library storage.
 * GLB stays the canonical internal and canister format.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { toArrayBuffer } from './bytes.js';
import { LIBRARY_MAX_BYTES, LIBRARY_MESSAGES, looksLikeGlb } from './model.js';

export const CONVERT_TRIANGLE_WARN = 200_000;
export const CONVERT_BYTE_WARN = 25 * 1024 * 1024;

export const CONVERTIBLE_FORMATS = ['glb', 'gltf', 'obj', 'fbx', 'stl', 'ply', 'dae', 'usdz'];
export const COMPANION_EXTENSIONS = ['bin', 'mtl', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tga'];

export const LIBRARY_FILE_ACCEPT = [
    '.glb', '.gltf', '.bin', '.obj', '.mtl', '.fbx', '.stl', '.ply', '.dae', '.usdz',
    '.png', '.jpg', '.jpeg', '.webp', '.tga',
    'model/gltf-binary', 'model/gltf+json',
].join(',');

export const CONVERT_MESSAGES = {
    empty: 'Choose a 3D file to add.',
    unsupported: 'Choose a GLB, glTF, OBJ, FBX, STL, PLY, DAE, or USDZ file. Companion .bin, .mtl, and texture files can be selected with the model.',
    notGlb: 'This .glb file is not a valid binary glTF.',
    convertFailed: 'Could not convert this file to GLB.',
    noMesh: 'This file has no triangle mesh to convert.',
    missingBuffer: 'This glTF file needs its companion .bin file. Select the .gltf and .bin together.',
};

const PRIMARY = new Set(CONVERTIBLE_FORMATS);
const COMPANION = new Set(COMPANION_EXTENSIONS);
const TEXTURE_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tga']);

/**
 * Convert Error helper.
 */
export class ConvertError extends Error {
    constructor(message) {
        super(message);
        this.name = 'ConvertError';
    }
}

function ensureFileReader() {
    if (typeof globalThis.ProgressEvent !== 'function') {
        globalThis.ProgressEvent = class ProgressEventPolyfill {
            constructor(type, init = {}) {
                this.type = type;
                this.lengthComputable = Boolean(init.lengthComputable);
                this.loaded = init.loaded || 0;
                this.total = init.total || 0;
            }
        };
    }
    if (typeof globalThis.FileReader === 'function') return;
    globalThis.FileReader = class FileReaderPolyfill {
        constructor() {
            this.result = null;
            this.error = null;
            this.onload = null;
            this.onloadend = null;
            this.onerror = null;
            this.readyState = 0;
        }

        readAsArrayBuffer(blob) {
            this.readyState = 1;
            Promise.resolve()
                .then(() => blob.arrayBuffer())
                .then((buffer) => {
                    this.result = buffer;
                    this.readyState = 2;
                    if (typeof this.onload === 'function') this.onload({ target: this });
                    if (typeof this.onloadend === 'function') this.onloadend({ target: this });
                })
                .catch((error) => {
                    this.error = error;
                    this.readyState = 2;
                    if (typeof this.onerror === 'function') this.onerror({ target: this });
                    if (typeof this.onloadend === 'function') this.onloadend({ target: this });
                });
        }
    };
}

/**
 * File extension.
 * @param {string} name
 * @returns {string}
 */
export function fileExtension(name) {
    if (typeof name !== 'string') return '';
    const base = name.trim().split(/[/\\]/).pop() || '';
    const dot = base.lastIndexOf('.');
    if (dot < 0 || dot === base.length - 1) return '';
    return base.slice(dot + 1).toLowerCase();
}

/**
 * File base name.
 * @param {string} name
 * @returns {string}
 */
export function fileBaseName(name) {
    if (typeof name !== 'string' || !name.trim()) return 'model';
    const base = name.trim().split(/[/\\]/).pop() || 'model';
    const dot = base.lastIndexOf('.');
    return (dot > 0 ? base.slice(0, dot) : base) || 'model';
}

/**
 * Detect source format.
 * @param {string} name
 * @param {Array} bytes
 * @returns {string}
 */
export function detectSourceFormat(name, bytes) {
    const ext = fileExtension(name);
    if (PRIMARY.has(ext)) return ext;
    if (bytes && looksLikeGlb(bytes)) return 'glb';
    return null;
}

/**
 * Return whether companion file name.
 * @param {string} name
 * @returns {boolean}
 */
export function isCompanionFileName(name) {
    return COMPANION.has(fileExtension(name));
}

/**
 * Conversion status text.
 * @param {*} format
 * @returns {string}
 */
export function conversionStatusText(format) {
    if (!format || format === 'glb') return 'Checking `.glb`…';
    return `Converting \`.${format}\` to \`.glb\`…`;
}

/**
 * Conversion warnings.
 * @param {object} options Fields: triangleCount, byteLength, missingTextures.
 * @returns {void}
 */
export function conversionWarnings({ triangleCount = 0, byteLength = 0, missingTextures = [] } = {}) {
    const warnings = [];
    if (triangleCount > CONVERT_TRIANGLE_WARN) {
        warnings.push(`This model is large (about ${triangleCount.toLocaleString('en-US')} triangles). Preview and placement may be slow.`);
    }
    if (byteLength > CONVERT_BYTE_WARN) {
        const mb = (byteLength / (1024 * 1024)).toFixed(1);
        warnings.push(`The GLB is ${mb} MB. Large files can slow preview and placement.`);
    }
    if (missingTextures.length) {
        warnings.push(`Some companion textures were not selected: ${missingTextures.join(', ')}.`);
    }
    return warnings;
}

/**
 * Glb file name.
 * @param {string} sourceName
 * @returns {*}
 */
export function glbFileName(sourceName) {
    return `${fileBaseName(sourceName)}.glb`;
}

function decodeText(bytes) {
    return new TextDecoder().decode(bytes);
}

function baseName(path) {
    if (typeof path !== 'string') return '';
    const clean = path.split('?')[0].split('#')[0];
    return decodeURIComponent(clean.split(/[/\\]/).pop() || '');
}

function selectedNameSet(files) {
    const names = new Set();
    for (const file of files) {
        const name = baseName(file.name);
        if (!name) continue;
        names.add(name);
        names.add(name.toLowerCase());
    }
    return names;
}

function hasSelected(names, uri) {
    const base = baseName(uri);
    return names.has(base) || names.has(base.toLowerCase());
}

async function readInputFile(file) {
    if (!file || typeof file.name !== 'string' || !file.name) {
        throw new ConvertError(CONVERT_MESSAGES.empty);
    }
    let bytes;
    if (file.bytes instanceof Uint8Array) {
        bytes = file.bytes;
    } else if (file.bytes instanceof ArrayBuffer) {
        bytes = new Uint8Array(file.bytes);
    } else if (typeof file.arrayBuffer === 'function') {
        bytes = new Uint8Array(await file.arrayBuffer());
    } else if (typeof file.bytes === 'function') {
        const loaded = await file.bytes();
        bytes = loaded instanceof Uint8Array ? loaded : new Uint8Array(loaded);
    } else {
        throw new ConvertError(CONVERT_MESSAGES.convertFailed);
    }
    const size = typeof file.size === 'number' ? file.size : bytes.byteLength;
    if (size > LIBRARY_MAX_BYTES || bytes.byteLength > LIBRARY_MAX_BYTES) {
        throw new ConvertError(LIBRARY_MESSAGES.tooLarge);
    }
    const blob = typeof Blob !== 'undefined' && file instanceof Blob
        ? file
        : new Blob([bytes]);
    return { name: file.name, bytes, size, blob };
}

function pickPrimary(files) {
    const primaries = files.filter((file) => detectSourceFormat(file.name, file.bytes));
    if (primaries.length) return primaries[0];
    if (files.some((file) => isCompanionFileName(file.name))) {
        throw new ConvertError(CONVERT_MESSAGES.unsupported);
    }
    throw new ConvertError(CONVERT_MESSAGES.unsupported);
}

function parseGltf(data, path, manager) {
    const loader = new GLTFLoader(manager);
    return new Promise((resolve, reject) => {
        try {
            loader.parse(data, path || '', resolve, (error) => {
                reject(error instanceof Error ? error : new ConvertError(CONVERT_MESSAGES.convertFailed));
            });
        } catch (error) {
            reject(error);
        }
    });
}

function parseUsd(bytes) {
    const loader = new USDLoader();
    return new Promise((resolve, reject) => {
        try {
            loader.parse(toArrayBuffer(bytes), '', resolve, (error) => {
                reject(error instanceof Error ? error : new ConvertError(CONVERT_MESSAGES.convertFailed));
            });
        } catch (error) {
            reject(error);
        }
    });
}

function inspectGltfUris(text) {
    const buffers = [];
    const images = [];
    try {
        const json = JSON.parse(text);
        for (const buffer of json.buffers || []) {
            if (buffer && typeof buffer.uri === 'string' && !buffer.uri.startsWith('data:')) {
                buffers.push(buffer.uri);
            }
        }
        for (const image of json.images || []) {
            if (image && typeof image.uri === 'string' && !image.uri.startsWith('data:')) {
                images.push(image.uri);
            }
        }
    } catch {
        return { buffers, images };
    }
    return { buffers, images };
}

function inspectObjCompanions(text) {
    const mtls = [];
    const maps = [];
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (/^mtllib\s+/i.test(line)) {
            mtls.push(...line.replace(/^mtllib\s+/i, '').split(/\s+/).filter(Boolean));
        } else if (/^usemap\s+/i.test(line)) {
            const name = line.replace(/^usemap\s+/i, '').trim();
            if (name) maps.push(name);
        }
    }
    return { mtls, maps };
}

function inspectMtlTextures(text) {
    const textures = [];
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith('#')) continue;
        const match = /^(map_\w+|bump|disp|decal|refl)\s+(.+)$/i.exec(line);
        if (!match) continue;
        const parts = match[2].trim().split(/\s+/);
        const file = parts[parts.length - 1];
        if (file && TEXTURE_EXT.has(fileExtension(file))) textures.push(file);
    }
    return textures;
}

async function withBlobUrls(files, run) {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        throw new ConvertError(CONVERT_MESSAGES.convertFailed);
    }
    const urls = [];
    const map = new Map();
    try {
        for (const file of files) {
            const url = URL.createObjectURL(file.blob);
            urls.push(url);
            const name = baseName(file.name);
            map.set(name, url);
            map.set(name.toLowerCase(), url);
        }
        const manager = new THREE.LoadingManager();
        manager.setURLModifier((url) => {
            const name = baseName(url);
            return map.get(name) || map.get(name.toLowerCase()) || url;
        });
        return await run({ manager, urlFor: (file) => map.get(baseName(file.name)) || map.get(baseName(file.name).toLowerCase()) });
    } finally {
        for (const url of urls) URL.revokeObjectURL(url);
    }
}

function fallbackMaterial() {
    return new THREE.MeshStandardMaterial({
        color: 0xb0b0b0,
        metalness: 0.05,
        roughness: 0.85,
    });
}

function toStandardMaterial(material) {
    if (!material) return fallbackMaterial();
    if (material.isMeshStandardMaterial || material.isMeshBasicMaterial) return material;
    const next = new THREE.MeshStandardMaterial();
    if (material.color) next.color.copy(material.color);
    if (material.emissive && next.emissive) next.emissive.copy(material.emissive);
    next.map = material.map || null;
    next.normalMap = material.normalMap || null;
    next.aoMap = material.aoMap || null;
    next.emissiveMap = material.emissiveMap || null;
    next.alphaMap = material.alphaMap || null;
    next.transparent = Boolean(material.transparent);
    next.opacity = typeof material.opacity === 'number' ? material.opacity : 1;
    next.side = material.side;
    next.name = material.name || '';
    next.vertexColors = Boolean(material.vertexColors);
    if (typeof material.shininess === 'number') {
        next.roughness = Math.min(1, Math.max(0, 1 - material.shininess / 100));
    }
    return next;
}

function normalizeMaterials(root) {
    root.traverse((child) => {
        if (!child.isMesh && !child.isSkinnedMesh) return;
        if (child.geometry && !child.geometry.getAttribute('normal')) {
            child.geometry.computeVertexNormals();
        }
        if (Array.isArray(child.material)) {
            child.material = child.material.map((material) => toStandardMaterial(material));
        } else {
            child.material = toStandardMaterial(child.material);
        }
    });
}

function asScene(object) {
    if (object && object.isScene) return object;
    const scene = new THREE.Scene();
    if (object) scene.add(object);
    return scene;
}

/**
 * Compute scene stats.
 * @param {*} root
 * @returns {object}
 */
export function computeSceneStats(root) {
    let meshCount = 0;
    let triangleCount = 0;
    if (root) {
        root.traverse((child) => {
            if ((!child.isMesh && !child.isSkinnedMesh) || !child.geometry) return;
            meshCount += 1;
            const geometry = child.geometry;
            const index = geometry.index;
            const position = geometry.getAttribute('position');
            if (index) triangleCount += Math.floor(index.count / 3);
            else if (position) triangleCount += Math.floor(position.count / 3);
        });
    }
    const box = new THREE.Box3();
    if (root) box.setFromObject(root);
    const size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
    return {
        meshCount,
        triangleCount,
        boundingBox: {
            x: Number(size.x.toFixed(4)),
            y: Number(size.y.toFixed(4)),
            z: Number(size.z.toFixed(4)),
        },
    };
}

function disposeRoot(root) {
    if (!root) return;
    root.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (!child.material) return;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
            if (material && typeof material.dispose === 'function') material.dispose();
        }
    });
}

async function exportGlb(scene, animations) {
    ensureFileReader();
    const exporter = new GLTFExporter();
    const result = await exporter.parseAsync(scene, {
        binary: true,
        onlyVisible: false,
        animations: animations && animations.length ? animations : [],
    });
    if (result instanceof ArrayBuffer) return new Uint8Array(result);
    if (result instanceof Uint8Array) return result;
    throw new ConvertError(CONVERT_MESSAGES.convertFailed);
}

/**
 * Export a Three.js object to canonical GLB bytes.
 * Used by the Starter Kit so generated blocks share the Library converter.
 */
export async function exportObjectToGlb(object, animations = []) {
    const scene = asScene(object);
    normalizeMaterials(scene);
    const stats = computeSceneStats(scene);
    if (!stats.meshCount || !stats.triangleCount) {
        throw new ConvertError(CONVERT_MESSAGES.noMesh);
    }
    const bytes = await exportGlb(scene, animations);
    if (!looksLikeGlb(bytes)) throw new ConvertError(CONVERT_MESSAGES.convertFailed);
    if (bytes.byteLength > LIBRARY_MAX_BYTES) throw new ConvertError(LIBRARY_MESSAGES.tooLarge);
    return { bytes, stats };
}

async function statsFromGlb(bytes) {
    try {
        const gltf = await parseGltf(toArrayBuffer(bytes), '');
        const root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
        const stats = computeSceneStats(root);
        disposeRoot(root);
        return stats;
    } catch {
        return {
            meshCount: 0,
            triangleCount: 0,
            boundingBox: { x: 0, y: 0, z: 0 },
        };
    }
}

async function loadObj(primary, companions, selected) {
    const text = decodeText(primary.bytes);
    const { mtls } = inspectObjCompanions(text);
    const missingTextures = [];
    const mtlFiles = companions.filter((file) => fileExtension(file.name) === 'mtl');
    for (const mtlName of mtls) {
        if (!hasSelected(selected, mtlName) && !mtlFiles.length) {
            missingTextures.push(mtlName);
        }
    }
    for (const mtl of mtlFiles) {
        for (const texture of inspectMtlTextures(decodeText(mtl.bytes))) {
            if (!hasSelected(selected, texture)) missingTextures.push(baseName(texture));
        }
    }

    const mtlFile = mtlFiles[0] || companions.find((file) => mtls.some((name) => hasSelected(selectedNameSet([file]), name)));
    if (!mtlFile) {
        return { object: new OBJLoader().parse(text), animations: [], missingTextures };
    }

    const textureFiles = companions.filter((file) => TEXTURE_EXT.has(fileExtension(file.name)));
    if (!textureFiles.length) {
        const materials = new MTLLoader().parse(decodeText(mtlFile.bytes), '');
        materials.preload();
        const loader = new OBJLoader();
        loader.setMaterials(materials);
        return { object: loader.parse(text), animations: [], missingTextures };
    }

    ensureFileReader();
    const object = await withBlobUrls([primary, ...companions], async ({ manager, urlFor }) => {
        const objLoader = new OBJLoader(manager);
        const mtlLoader = new MTLLoader(manager);
        const materials = await mtlLoader.loadAsync(urlFor(mtlFile));
        materials.preload();
        objLoader.setMaterials(materials);
        return objLoader.loadAsync(urlFor(primary));
    });
    return { object, animations: [], missingTextures };
}

async function loadGltfSource(primary, companions, selected) {
    const missingTextures = [];
    const isBinary = looksLikeGlb(primary.bytes);
    if (!isBinary) {
        const { buffers, images } = inspectGltfUris(decodeText(primary.bytes));
        const missingBuffers = buffers.filter((uri) => !hasSelected(selected, uri));
        if (missingBuffers.length) {
            throw new ConvertError(CONVERT_MESSAGES.missingBuffer);
        }
        for (const uri of images) {
            if (!hasSelected(selected, uri)) missingTextures.push(baseName(uri));
        }
        if (buffers.length || images.length || companions.length) {
            ensureFileReader();
            const gltf = await withBlobUrls([primary, ...companions], ({ manager, urlFor }) => {
                const loader = new GLTFLoader(manager);
                return loader.loadAsync(urlFor(primary));
            });
            return { object: gltf.scene, animations: gltf.animations || [], missingTextures };
        }
        const gltf = await parseGltf(decodeText(primary.bytes), '');
        return { object: gltf.scene, animations: gltf.animations || [], missingTextures };
    }
    const gltf = await parseGltf(toArrayBuffer(primary.bytes), '');
    return { object: gltf.scene, animations: gltf.animations || [], missingTextures };
}

async function loadSource(format, primary, companions, selected) {
    if (format === 'obj') return loadObj(primary, companions, selected);
    if (format === 'gltf') return loadGltfSource(primary, companions, selected);
    if (format === 'stl') {
        const geometry = new STLLoader().parse(toArrayBuffer(primary.bytes));
        return {
            object: new THREE.Mesh(geometry, fallbackMaterial()),
            animations: [],
            missingTextures: [],
        };
    }
    if (format === 'ply') {
        const geometry = new PLYLoader().parse(toArrayBuffer(primary.bytes));
        return {
            object: new THREE.Mesh(geometry, fallbackMaterial()),
            animations: [],
            missingTextures: [],
        };
    }
    if (format === 'fbx') {
        const object = new FBXLoader().parse(toArrayBuffer(primary.bytes), '');
        return { object, animations: object.animations || [], missingTextures: [] };
    }
    if (format === 'dae') {
        const parsed = new ColladaLoader().parse(decodeText(primary.bytes), '');
        if (!parsed || !parsed.scene) throw new ConvertError(CONVERT_MESSAGES.convertFailed);
        return { object: parsed.scene, animations: parsed.animations || [], missingTextures: [] };
    }
    if (format === 'usdz') {
        const object = await parseUsd(primary.bytes);
        return { object, animations: object.animations || [], missingTextures: [] };
    }
    throw new ConvertError(CONVERT_MESSAGES.unsupported);
}

/**
 * Convert one or more selected files to canonical GLB bytes.
 * Accepts browser File objects or `{ name, bytes }` records.
 */
export async function convertFilesToGlb(fileList, { onStatus } = {}) {
    const rawFiles = Array.from(fileList || []).filter(Boolean);
    if (!rawFiles.length) throw new ConvertError(CONVERT_MESSAGES.empty);

    const files = [];
    let total = 0;
    for (const raw of rawFiles) {
        const file = await readInputFile(raw);
        total += file.bytes.byteLength;
        files.push(file);
    }
    if (total > LIBRARY_MAX_BYTES) throw new ConvertError(LIBRARY_MESSAGES.tooLarge);

    const primary = pickPrimary(files);
    const format = detectSourceFormat(primary.name, primary.bytes);
    if (!format) throw new ConvertError(CONVERT_MESSAGES.unsupported);

    if (typeof onStatus === 'function') onStatus(conversionStatusText(format));

    const companions = files.filter((file) => file !== primary);
    const selected = selectedNameSet(files);
    const fileName = glbFileName(primary.name);

    if (format === 'glb') {
        if (!looksLikeGlb(primary.bytes)) throw new ConvertError(CONVERT_MESSAGES.notGlb);
        const stats = await statsFromGlb(primary.bytes);
        return {
            bytes: primary.bytes,
            fileName,
            sourceFormat: 'glb',
            stats,
            warnings: conversionWarnings({
                triangleCount: stats.triangleCount,
                byteLength: primary.bytes.byteLength,
            }),
        };
    }

    let loaded;
    try {
        loaded = await loadSource(format, primary, companions, selected);
    } catch (error) {
        if (error instanceof ConvertError) throw error;
        const detail = error && error.message ? error.message : CONVERT_MESSAGES.convertFailed;
        throw new ConvertError(`${CONVERT_MESSAGES.convertFailed} ${detail}`);
    }

    const scene = asScene(loaded.object);
    normalizeMaterials(scene);
    const stats = computeSceneStats(scene);
    if (!stats.meshCount || !stats.triangleCount) {
        disposeRoot(scene);
        throw new ConvertError(CONVERT_MESSAGES.noMesh);
    }

    let bytes;
    try {
        bytes = await exportGlb(scene, loaded.animations);
    } catch (error) {
        disposeRoot(scene);
        if (error instanceof ConvertError) throw error;
        throw new ConvertError(CONVERT_MESSAGES.convertFailed);
    }
    disposeRoot(scene);

    if (!looksLikeGlb(bytes)) throw new ConvertError(CONVERT_MESSAGES.convertFailed);
    if (bytes.byteLength > LIBRARY_MAX_BYTES) throw new ConvertError(LIBRARY_MESSAGES.tooLarge);

    return {
        bytes,
        fileName,
        sourceFormat: format,
        stats,
        warnings: conversionWarnings({
            triangleCount: stats.triangleCount,
            byteLength: bytes.byteLength,
            missingTextures: loaded.missingTextures || [],
        }),
    };
}
