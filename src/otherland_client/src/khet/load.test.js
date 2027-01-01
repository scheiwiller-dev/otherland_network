import { describe, expect, it } from 'vitest';
import { khetBytes, lodSkipsPhysics } from './lodBytes.js';

describe('khet LOD bytes and physics', () => {
    it('uses only lodGltfData for distant LOD rendering', () => {
        const full = new Uint8Array([1, 2, 3]).buffer;
        const lod = new Uint8Array([9, 9]).buffer;
        expect(khetBytes({ gltfData: full, lodGltfData: lod }, true)).toBe(lod);
        expect(khetBytes({ gltfData: full }, true)).toBeNull();
        expect(khetBytes({ gltfData: full }, false)).toBe(full);
    });

    it('skips physics bodies for distant LOD representations', () => {
        expect(lodSkipsPhysics(true)).toBe(true);
        expect(lodSkipsPhysics(false)).toBe(false);
    });
});
