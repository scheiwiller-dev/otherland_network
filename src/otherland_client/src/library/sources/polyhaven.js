/** Poly Haven CC0 models. Uses the lowest glTF resolution for faster browser loads. */
import { fetchBytes, fetchJson, fileNameFromUrl, matchesQuery, SourceError, SOURCE_MESSAGES } from './http.js';

const ASSETS_URL = 'https://api.polyhaven.com/assets?t=models';
const FILES_URL = 'https://api.polyhaven.com/files';
const RESOLUTION_ORDER = ['1k', '2k', '4k', '8k'];

let cachedAssets = null;

export function resetPolyhavenCache() {
    cachedAssets = null;
}

function toItem(id, raw) {
    if (!id || !raw || typeof raw !== 'object') return null;
    return {
        id,
        sourceId: 'polyhaven',
        name: typeof raw.name === 'string' && raw.name ? raw.name : id,
        thumbnail: typeof raw.thumbnail_url === 'string' ? raw.thumbnail_url : '',
        license: 'CC0',
        tags: Array.isArray(raw.tags) ? raw.tags : [],
        attribution: 'Poly Haven',
    };
}

async function loadAssets(fetchImpl) {
    if (cachedAssets) return cachedAssets;
    const data = await fetchJson(ASSETS_URL, { fetchImpl });
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new SourceError(SOURCE_MESSAGES.invalid);
    }
    cachedAssets = Object.entries(data).map(([id, raw]) => toItem(id, raw)).filter(Boolean);
    return cachedAssets;
}

function pickGltfVariant(files) {
    const gltf = files && files.gltf;
    if (!gltf || typeof gltf !== 'object') return null;
    for (const resolution of RESOLUTION_ORDER) {
        const pack = gltf[resolution] && gltf[resolution].gltf;
        if (pack && typeof pack.url === 'string') {
            return { resolution, pack };
        }
    }
    const first = Object.values(gltf).find((entry) => entry && entry.gltf && entry.gltf.url);
    return first ? { resolution: 'custom', pack: first.gltf } : null;
}

export const polyhavenSource = {
    id: 'polyhaven',
    name: 'Poly Haven',
    description: 'Free CC0 Poly Haven models. Imports the lowest-resolution glTF pack.',
    requiresApiKey: false,
    isConfigured() {
        return true;
    },
    async search(query, { fetchImpl = fetch, limit = 24 } = {}) {
        const items = (await loadAssets(fetchImpl)).filter((item) => matchesQuery(item, query));
        return items.slice(0, Math.max(1, limit));
    },
    async fetchModel(item, { fetchImpl = fetch } = {}) {
        if (!item || !item.id) throw new SourceError(SOURCE_MESSAGES.invalid);
        const files = await fetchJson(`${FILES_URL}/${encodeURIComponent(item.id)}`, { fetchImpl });
        const chosen = pickGltfVariant(files);
        if (!chosen) throw new SourceError('This Poly Haven model has no downloadable glTF.');
        const primaryName = fileNameFromUrl(chosen.pack.url, `${item.id}.gltf`);
        const downloaded = [{
            name: primaryName,
            bytes: await fetchBytes(chosen.pack.url, { fetchImpl }),
        }];
        const includes = chosen.pack.include && typeof chosen.pack.include === 'object'
            ? chosen.pack.include
            : {};
        for (const [relative, meta] of Object.entries(includes)) {
            if (!meta || typeof meta.url !== 'string') continue;
            downloaded.push({
                name: fileNameFromUrl(relative, relative),
                bytes: await fetchBytes(meta.url, { fetchImpl }),
            });
        }
        return { files: downloaded, item };
    },
};
