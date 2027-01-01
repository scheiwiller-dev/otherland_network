/**
 * Chunked user_node blob upload/download.
 * Chunk size stays just under the 2 MB ingress limit. Retries are bounded
 * and skip already-stored chunks on the canister (idempotent writes).
 */
import { withRetry } from '../utils/retry.js';
import { unwrapNodeResult } from '../utils/nodeResult.js';

export const KHET_CHUNK_SIZE = 2000000;

/**
 * Parse a canister gltfDataRef into node id, blob id, and byte size.
 * @param {*} gltfDataRef Candid optional blob reference.
 * @returns {{nodeId: *, blobId: string, size: number}|null}
 */
export function blobRefParts(gltfDataRef) {
    const ref = Array.isArray(gltfDataRef) ? gltfDataRef[0] : null;
    if (!Array.isArray(ref) || ref.length < 3) return null;
    const size = Number(ref[2]);
    if (!ref[1] || !Number.isFinite(size) || size < 0) return null;
    return { nodeId: ref[0], blobId: ref[1], size };
}

/**
 * Return how many chunks a byte length needs.
 * @param {number} byteLength Payload size.
 * @param {number} chunkSize Chunk size in bytes.
 * @returns {number}
 */
export function chunkCount(byteLength, chunkSize = KHET_CHUNK_SIZE) {
    const size = Number(byteLength) || 0;
    if (size <= 0) return 0;
    return Math.ceil(size / chunkSize);
}

function asBytes(chunk) {
    if (!chunk) return null;
    if (chunk instanceof Uint8Array) return chunk;
    if (chunk instanceof ArrayBuffer) return new Uint8Array(chunk);
    if (ArrayBuffer.isView(chunk)) {
        return new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    }
    if (Array.isArray(chunk)) return new Uint8Array(chunk);
    return null;
}

function unwrapChunk(chunkOpt) {
    if (!chunkOpt) return null;
    if (Array.isArray(chunkOpt)) {
        if (!chunkOpt.length) return null;
        return asBytes(chunkOpt[0]);
    }
    return asBytes(chunkOpt);
}

function throwIfAborted(signal) {
    if (signal?.aborted) {
        const error = new Error('Asset download aborted');
        error.name = 'AbortError';
        error.aborted = true;
        throw error;
    }
}

/** Download every chunk of a blob, retrying transient query failures. */
export async function downloadBlobChunks({
    actor,
    blobId,
    size,
    chunkSize = KHET_CHUNK_SIZE,
    onProgress = null,
    retry = {},
    signal = null,
} = {}) {
    if (!actor?.getBlobChunk) throw new Error('This node cannot download asset chunks.');
    const totalSize = Number(size) || 0;
    const totalChunks = chunkCount(totalSize, chunkSize);
    if (!blobId || totalChunks === 0) return new Uint8Array(0);

    const parts = [];
    for (let index = 0; index < totalChunks; index += 1) {
        throwIfAborted(signal);
        const bytes = await withRetry(async () => {
            throwIfAborted(signal);
            const chunkOpt = await actor.getBlobChunk(blobId, index);
            const chunk = unwrapChunk(chunkOpt);
            if (!chunk || !chunk.length) {
                throw new Error(`Missing chunk ${index + 1} of ${totalChunks}`);
            }
            return chunk;
        }, retry);
        parts.push(bytes);
        if (typeof onProgress === 'function') {
            onProgress({
                current: index + 1,
                total: totalChunks,
                percent: ((index + 1) / totalChunks) * 100,
            });
        }
    }

    const out = new Uint8Array(totalSize);
    let offset = 0;
    for (const chunk of parts) {
        out.set(chunk, offset);
        offset += chunk.length;
    }
    return out;
}

/** Upload blob bytes in 2 MB chunks. storeBlobChunk is safe to retry. */
export async function uploadBlobChunks({
    actor,
    blobId,
    data,
    chunkSize = KHET_CHUNK_SIZE,
    onProgress = null,
    retry = {},
} = {}) {
    if (!actor?.storeBlobChunk) throw new Error('This node cannot store asset chunks.');
    const bytes = asBytes(data);
    if (!bytes) throw new Error('No asset bytes to upload.');
    const totalChunks = chunkCount(bytes.byteLength, chunkSize);
    for (let index = 0; index < totalChunks; index += 1) {
        const start = index * chunkSize;
        const end = Math.min(start + chunkSize, bytes.byteLength);
        const chunk = bytes.subarray(start, end);
        await withRetry(
            async () => unwrapNodeResult(await actor.storeBlobChunk(blobId, index, chunk)),
            retry,
        );
        if (typeof onProgress === 'function') {
            onProgress({
                current: index + 1,
                total: totalChunks,
                percent: ((index + 1) / totalChunks) * 100,
            });
        }
    }
    return { totalChunks, size: bytes.byteLength };
}
