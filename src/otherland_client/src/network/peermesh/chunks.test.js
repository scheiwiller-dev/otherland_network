import { describe, expect, it } from 'vitest';
import {
    assembleChunks,
    missingChunkIndexes,
    splitIntoChunks,
} from './chunks.js';
import { asUint8Array } from './codec.js';

describe('peermesh chunk helpers', () => {
    it('splits bytes and reports missing indexes', () => {
        const data = new Uint8Array([1, 2, 3, 4, 5]);
        const chunks = splitIntoChunks(data, 2);
        expect(chunks).toHaveLength(3);
        expect([...chunks[0]]).toEqual([1, 2]);
        expect([...chunks[2]]).toEqual([5]);

        const pending = {
            chunks: new Map([[0, chunks[0]], [2, chunks[2]]]),
            totalChunks: 3,
            totalSize: 5,
        };
        expect(missingChunkIndexes(pending)).toEqual([1]);
        pending.chunks.set(1, chunks[1]);
        expect(missingChunkIndexes(pending)).toEqual([]);
        expect([...assembleChunks(pending)]).toEqual([1, 2, 3, 4, 5]);
    });

    it('normalizes ArrayBuffer views for chunk payloads', () => {
        const bytes = asUint8Array(new Uint8Array([9, 8]).buffer);
        expect(bytes).toBeInstanceOf(Uint8Array);
        expect([...bytes]).toEqual([9, 8]);
    });
});
