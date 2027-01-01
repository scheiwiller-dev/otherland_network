/** Shared fetch helpers for online model sources. */
import { readBoundedBody } from '../bytes.js';
import { LIBRARY_MAX_BYTES, classifyFetchFailure } from '../model.js';

export const SOURCE_MESSAGES = {
    network: 'Could not reach this online source. Check the connection and try again.',
    cors: 'This online source blocked the browser request (CORS), or the address cannot be reached.',
    http: (status) => `The source returned ${status}.`,
    invalid: 'This online source returned data that could not be read.',
    tooLarge: 'That model exceeds the 100MB size limit.',
    missingKey: 'Connect a free Poly Pizza API key to search this source.',
    needQuery: 'Enter a search term for this source.',
};

export class SourceError extends Error {
    constructor(message) {
        super(message);
        this.name = 'SourceError';
    }
}

function failFromCatch(error) {
    if (error instanceof SourceError) return error;
    const reason = classifyFetchFailure(error);
    return new SourceError(reason === 'cors' ? SOURCE_MESSAGES.cors : SOURCE_MESSAGES.network);
}

export async function fetchJson(url, { fetchImpl = fetch, headers } = {}) {
    let response;
    try {
        response = await fetchImpl(url, { mode: 'cors', credentials: 'omit', headers });
    } catch (error) {
        throw failFromCatch(error);
    }
    if (!response || !response.ok) {
        const status = response ? response.status : 0;
        throw new SourceError(status ? SOURCE_MESSAGES.http(status) : SOURCE_MESSAGES.network);
    }
    try {
        return await response.json();
    } catch {
        throw new SourceError(SOURCE_MESSAGES.invalid);
    }
}

export async function fetchBytes(url, { fetchImpl = fetch, headers, maxBytes = LIBRARY_MAX_BYTES } = {}) {
    let response;
    try {
        response = await fetchImpl(url, { mode: 'cors', credentials: 'omit', headers });
    } catch (error) {
        throw failFromCatch(error);
    }
    if (!response || !response.ok) {
        const status = response ? response.status : 0;
        throw new SourceError(status ? SOURCE_MESSAGES.http(status) : SOURCE_MESSAGES.network);
    }
    const body = await readBoundedBody(response, maxBytes);
    if (!body.ok) throw new SourceError(SOURCE_MESSAGES.tooLarge);
    return body.bytes;
}

export function fileNameFromUrl(url, fallback = 'model.glb') {
    try {
        const base = new URL(url).pathname.split('/').filter(Boolean).pop();
        return base ? decodeURIComponent(base) : fallback;
    } catch {
        return fallback;
    }
}

export function matchesQuery(item, query) {
    const needle = String(query || '').trim().toLowerCase();
    if (!needle) return true;
    const haystack = [item.name, item.id, item.license, ...(item.tags || [])]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
    return haystack.includes(needle);
}
