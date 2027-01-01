/** Khronos glTF Sample Assets — free sample models with optional .glb variants. */
import { fetchBytes, fetchJson, matchesQuery, SourceError, SOURCE_MESSAGES } from './http.js';

const INDEX_URL = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/model-index.json';
const MODEL_ROOT = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models';

let cachedIndex = null;

export function resetKhronosCache() {
    cachedIndex = null;
}

function variantFolder(variantKey) {
    if (variantKey === 'glTF-Binary' || String(variantKey).startsWith('glTF-Binary')) return 'glTF-Binary';
    if (variantKey === 'glTF-Embedded') return 'glTF-Embedded';
    return 'glTF';
}

function pickVariant(variants) {
    if (!variants || typeof variants !== 'object') return null;
    if (variants['glTF-Binary']) {
        return { key: 'glTF-Binary', file: variants['glTF-Binary'], format: 'glb' };
    }
    if (variants.glTF) return { key: 'glTF', file: variants.glTF, format: 'gltf' };
    if (variants['glTF-Embedded']) {
        return { key: 'glTF-Embedded', file: variants['glTF-Embedded'], format: 'gltf' };
    }
    return null;
}

function toItem(raw) {
    if (!raw || typeof raw.name !== 'string') return null;
    const variant = pickVariant(raw.variants);
    if (!variant) return null;
    const screenshot = typeof raw.screenshot === 'string' ? raw.screenshot : '';
    return {
        id: raw.name,
        sourceId: 'khronos',
        name: typeof raw.label === 'string' && raw.label ? raw.label : raw.name,
        thumbnail: screenshot ? `${MODEL_ROOT}/${raw.name}/${screenshot}` : '',
        license: 'Khronos sample asset',
        tags: Array.isArray(raw.tags) ? raw.tags : [],
        attribution: 'Khronos Group glTF Sample Assets',
        variant,
    };
}

async function loadIndex(fetchImpl) {
    if (cachedIndex) return cachedIndex;
    const data = await fetchJson(INDEX_URL, { fetchImpl });
    if (!Array.isArray(data)) throw new SourceError(SOURCE_MESSAGES.invalid);
    cachedIndex = data.map(toItem).filter(Boolean);
    return cachedIndex;
}

export const khronosSource = {
    id: 'khronos',
    name: 'Khronos glTF Samples',
    description: 'Free Khronos glTF Sample Assets. Prefers binary .glb files.',
    requiresApiKey: false,
    isConfigured() {
        return true;
    },
    async search(query, { fetchImpl = fetch, limit = 24 } = {}) {
        const items = (await loadIndex(fetchImpl)).filter((item) => matchesQuery(item, query));
        return items.slice(0, Math.max(1, limit));
    },
    async fetchModel(item, { fetchImpl = fetch } = {}) {
        if (!item || !item.id || !item.variant) throw new SourceError(SOURCE_MESSAGES.invalid);
        const folder = variantFolder(item.variant.key);
        const url = `${MODEL_ROOT}/${item.id}/${folder}/${item.variant.file}`;
        const bytes = await fetchBytes(url, { fetchImpl });
        return {
            files: [{ name: item.variant.file, bytes }],
            item,
        };
    },
};
