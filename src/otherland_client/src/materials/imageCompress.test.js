import { describe, expect, it } from 'vitest';
import {
    MAX_IMAGE_EDGE,
    computeTargetSize,
    validateImageFile,
} from './imageCompress.js';

describe('custom image validation and resize math', () => {
    it('accepts png/jpg/webp/gif and rejects other files', () => {
        expect(validateImageFile({ name: 'art.png', type: 'image/png', size: 1200 }).ok).toBe(true);
        expect(validateImageFile({ name: 'photo.JPG', type: '', size: 1200 }).ok).toBe(true);
        expect(validateImageFile({ name: 'loop.gif', type: 'image/gif', size: 800 }).ok).toBe(true);
        expect(validateImageFile({ name: 'model.glb', type: 'model/gltf-binary', size: 800 }).ok).toBe(false);
        expect(validateImageFile({ name: 'huge.png', type: 'image/png', size: 20 * 1024 * 1024 }).ok).toBe(false);
    });

    it('caps the longest side at 1024px', () => {
        expect(computeTargetSize(800, 600)).toEqual({ width: 800, height: 600, scaled: false });
        expect(computeTargetSize(2048, 1024)).toEqual({ width: 1024, height: 512, scaled: true });
        expect(computeTargetSize(500, 2000, MAX_IMAGE_EDGE)).toEqual({ width: 256, height: 1024, scaled: true });
    });
});
