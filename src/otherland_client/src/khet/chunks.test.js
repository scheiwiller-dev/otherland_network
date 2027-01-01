import { describe, expect, it, vi } from 'vitest';
import {
    blobRefParts,
    chunkCount,
    downloadBlobChunks,
    KHET_CHUNK_SIZE,
    uploadBlobChunks,
} from './chunks.js';

describe('khet chunk helpers', () => {
    it('reads blob id and size from a canister gltfDataRef', () => {
        expect(blobRefParts([['aaaaa-aa', 'blob-1', 12n]])).toEqual({
            nodeId: 'aaaaa-aa',
            blobId: 'blob-1',
            size: 12,
        });
        expect(blobRefParts([])).toBeNull();
        expect(blobRefParts(null)).toBeNull();
    });

    it('counts 2 MB chunks', () => {
        expect(chunkCount(0)).toBe(0);
        expect(chunkCount(1)).toBe(1);
        expect(chunkCount(KHET_CHUNK_SIZE)).toBe(1);
        expect(chunkCount(KHET_CHUNK_SIZE + 1)).toBe(2);
    });

    it('retries a missing chunk query and then assembles the blob', async () => {
        const payload = new Uint8Array([1, 2, 3, 4]);
        const getBlobChunk = vi.fn()
            .mockResolvedValueOnce([])
            .mockResolvedValueOnce([payload]);
        const onProgress = vi.fn();
        const bytes = await downloadBlobChunks({
            actor: { getBlobChunk },
            blobId: 'blob-1',
            size: 4,
            chunkSize: 10,
            onProgress,
            retry: { attempts: 3, sleep: async () => {} },
        });
        expect([...bytes]).toEqual([1, 2, 3, 4]);
        expect(getBlobChunk).toHaveBeenCalledTimes(2);
        expect(onProgress).toHaveBeenCalledWith({ current: 1, total: 1, percent: 100 });
    });

    it('uploads chunks and reports progress', async () => {
        const storeBlobChunk = vi.fn(async () => ({ ok: null }));
        const data = new Uint8Array(5);
        const onProgress = vi.fn();
        const result = await uploadBlobChunks({
            actor: { storeBlobChunk },
            blobId: 'blob-2',
            data,
            chunkSize: 2,
            onProgress,
            retry: { attempts: 2, sleep: async () => {} },
        });
        expect(result.totalChunks).toBe(3);
        expect(storeBlobChunk).toHaveBeenCalledTimes(3);
        expect(onProgress).toHaveBeenLastCalledWith({ current: 3, total: 3, percent: 100 });
    });

    it('retries a transient storeBlobChunk failure', async () => {
        const storeBlobChunk = vi.fn()
            .mockRejectedValueOnce(new Error('Failed to fetch'))
            .mockResolvedValueOnce({ ok: null });
        await uploadBlobChunks({
            actor: { storeBlobChunk },
            blobId: 'blob-3',
            data: new Uint8Array([9]),
            chunkSize: 10,
            retry: { attempts: 3, sleep: async () => {} },
        });
        expect(storeBlobChunk).toHaveBeenCalledTimes(2);
    });

    it('aborts a chunk download when the node switch signal fires', async () => {
        const controller = new AbortController();
        const getBlobChunk = vi.fn(async () => {
            controller.abort();
            return [new Uint8Array([1, 2])];
        });
        await expect(downloadBlobChunks({
            actor: { getBlobChunk },
            blobId: 'blob-abort',
            size: 4,
            chunkSize: 2,
            signal: controller.signal,
            retry: { attempts: 2, sleep: async () => {} },
        })).rejects.toMatchObject({ name: 'AbortError' });
    });

    it('does not retry a permanent unauthorized storeBlobChunk Result', async () => {
        const storeBlobChunk = vi.fn(async () => ({ err: { unauthorized: null } }));
        await expect(uploadBlobChunks({
            actor: { storeBlobChunk },
            blobId: 'blob-4',
            data: new Uint8Array([1]),
            chunkSize: 10,
            retry: { attempts: 4, sleep: async () => {} },
        })).rejects.toThrow(/not allowed/);
        expect(storeBlobChunk).toHaveBeenCalledTimes(1);
    });
});
