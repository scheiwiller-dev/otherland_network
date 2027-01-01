/**
 * Chunked PeerJS asset transfer helpers.
 * Hosts split GLB bytes into 5 MB pieces; guests reassemble and hash-check them.
 */

export const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB per chunk

export function splitIntoChunks(data, chunkSize = CHUNK_SIZE) {
    const chunks = [];
    const totalChunks = Math.ceil(data.byteLength / chunkSize);
    for (let i = 0; i < totalChunks; i++) {
        const start = i * chunkSize;
        const end = Math.min(start + chunkSize, data.byteLength);
        chunks.push(data.slice(start, end));
    }
    return chunks;
}

export async function computeSHA256(data) {
    const buffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buffer))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
}

/** Indexes that never arrived for a pending transfer. */
export function missingChunkIndexes(pending) {
    if (!pending?.totalChunks) return [];
    const missing = [];
    for (let index = 0; index < pending.totalChunks; index += 1) {
        if (!pending.chunks?.has(index)) missing.push(index);
    }
    return missing;
}

/** Concatenate received chunks in index order into one GLB buffer. */
export function assembleChunks(pending) {
    const sortedChunks = Array.from(pending.chunks.entries())
        .sort((a, b) => a[0] - b[0])
        .map(entry => entry[1]);
    const gltfData = new Uint8Array(pending.totalSize);
    let offset = 0;
    for (const chunk of sortedChunks) {
        gltfData.set(chunk, offset);
        offset += chunk.length;
    }
    return gltfData;
}
