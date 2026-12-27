import { describe, expect, it } from 'vitest';
import { editorViewportMetrics } from './chrome.js';

describe('editor chrome viewport', () => {
    it('frames the 3D view between the docked panels', () => {
        const metrics = editorViewportMetrics({ innerWidth: 1280, innerHeight: 800 });
        expect(metrics.top).toBe(56);
        expect(metrics.left).toBe(280);
        expect(metrics.right).toBe(320);
        expect(metrics.width).toBe(1280 - 280 - 320);
        expect(metrics.height).toBe(800 - 56);
    });
});
