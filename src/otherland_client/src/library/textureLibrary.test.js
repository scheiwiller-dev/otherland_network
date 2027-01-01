import { beforeEach, describe, expect, it } from 'vitest';
import {
    clearMemoryTextureStore,
    getTextureEntry,
    hashTextureBytes,
    listTextureEntries,
    saveTextureEntry,
} from './textureLibrary.js';

describe('reusable texture library', () => {
    beforeEach(() => {
        clearMemoryTextureStore();
    });

    it('dedupes identical image bytes by content hash', async () => {
        const bytes = new Uint8Array([9, 8, 7, 6, 5]);
        const first = await saveTextureEntry({
            name: 'Brick Photo',
            mime: 'image/webp',
            bytes,
            now: '2026-12-21T00:00:00.000Z',
        });
        const second = await saveTextureEntry({
            name: 'Another Name',
            mime: 'image/webp',
            bytes: new Uint8Array([9, 8, 7, 6, 5]),
            now: '2026-12-21T01:00:00.000Z',
        });
        expect(first.hash).toBe(await hashTextureBytes(bytes));
        expect(second.hash).toBe(first.hash);
        expect(second.reused).toBe(true);
        expect(second.name).toBe('Brick Photo');
        const listed = await listTextureEntries();
        expect(listed).toHaveLength(1);
        const loaded = await getTextureEntry(first.hash);
        expect(Array.from(loaded.bytes)).toEqual([9, 8, 7, 6, 5]);
    });

    it('stores distinct hashes as separate reusable textures', async () => {
        await saveTextureEntry({ name: 'A', mime: 'image/png', bytes: new Uint8Array([1, 2, 3]) });
        await saveTextureEntry({ name: 'B', mime: 'image/png', bytes: new Uint8Array([3, 2, 1]) });
        const listed = await listTextureEntries();
        expect(listed).toHaveLength(2);
        expect(new Set(listed.map((entry) => entry.hash)).size).toBe(2);
    });
});
