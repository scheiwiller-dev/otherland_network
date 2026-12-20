/** Poly Pizza search. Requires a user-provided free API key stored locally. */
import { fetchBytes, fetchJson, fileNameFromUrl, SourceError, SOURCE_MESSAGES } from './http.js';
import { readSourceApiKey } from './keys.js';

const SEARCH_ROOT = 'https://api.poly.pizza/v1.1/search';

function authHeaders(storage) {
    const key = readSourceApiKey('polypizza', storage);
    if (!key) throw new SourceError(SOURCE_MESSAGES.missingKey);
    return { 'x-auth-token': key };
}

function toItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = raw.ID || raw.id;
    if (!id) return null;
    const creator = raw.Creator && raw.Creator.Username ? raw.Creator.Username : '';
    return {
        id: String(id),
        sourceId: 'polypizza',
        name: typeof raw.Title === 'string' && raw.Title ? raw.Title : String(id),
        thumbnail: typeof raw.Thumbnail === 'string' ? raw.Thumbnail : '',
        license: typeof raw.Licence === 'string' ? raw.Licence : (raw.License || ''),
        tags: Array.isArray(raw.Tags) ? raw.Tags : [],
        attribution: typeof raw.Attribution === 'string' ? raw.Attribution : creator,
        downloadUrl: typeof raw.Download === 'string' ? raw.Download : '',
    };
}

export const polypizzaSource = {
    id: 'polypizza',
    name: 'Poly Pizza',
    description: 'Free CC0 and CC-BY models. Connect your own Poly Pizza API key to browse.',
    requiresApiKey: true,
    isConfigured(storage) {
        return Boolean(readSourceApiKey('polypizza', storage));
    },
    async search(query, { fetchImpl = fetch, limit = 24, storage } = {}) {
        const keyword = String(query || '').trim();
        if (!keyword) throw new SourceError(SOURCE_MESSAGES.needQuery);
        const headers = authHeaders(storage);
        const url = `${SEARCH_ROOT}/${encodeURIComponent(keyword)}?Limit=${Math.min(32, Math.max(1, limit))}`;
        const data = await fetchJson(url, { fetchImpl, headers });
        const results = Array.isArray(data && data.results) ? data.results : [];
        return results.map(toItem).filter(Boolean);
    },
    async fetchModel(item, { fetchImpl = fetch, storage } = {}) {
        if (!item || !item.downloadUrl) throw new SourceError('This Poly Pizza model has no GLB download.');
        const headers = authHeaders(storage);
        const bytes = await fetchBytes(item.downloadUrl, { fetchImpl, headers });
        return {
            files: [{ name: fileNameFromUrl(item.downloadUrl, `${item.id}.glb`), bytes }],
            item,
        };
    },
};
