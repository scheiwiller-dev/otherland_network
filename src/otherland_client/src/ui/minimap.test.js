import { describe, expect, it } from 'vitest';
import {
    DEFAULT_MINIMAP_ZOOM,
    MAX_MINIMAP_ZOOM,
    MIN_MINIMAP_ZOOM,
    MINIMAP_ZOOM_STEP,
    clampMinimapZoom,
    formatMinimapZoomLabel,
    minimapCameraUp,
    minimapZoomFactor,
} from './minimap.js';

describe('minimap zoom helpers', () => {
    it('clamps zoom steps to the configured range', () => {
        expect(clampMinimapZoom(DEFAULT_MINIMAP_ZOOM)).toBe(DEFAULT_MINIMAP_ZOOM);
        expect(clampMinimapZoom(MIN_MINIMAP_ZOOM - MINIMAP_ZOOM_STEP)).toBe(MIN_MINIMAP_ZOOM);
        expect(clampMinimapZoom(MAX_MINIMAP_ZOOM + MINIMAP_ZOOM_STEP)).toBe(MAX_MINIMAP_ZOOM);
        expect(clampMinimapZoom(Number.NaN)).toBe(DEFAULT_MINIMAP_ZOOM);
    });

    it('labels zoom as a factor and meter range', () => {
        expect(formatMinimapZoomLabel(25)).toBe('1.0x · 25m');
        expect(minimapZoomFactor(12.5)).toBeCloseTo(2, 5);
        expect(formatMinimapZoomLabel(50)).toBe('0.5x · 50m');
    });

    it('points the top-down camera up along player forward', () => {
        const yaw0 = minimapCameraUp(0);
        expect(yaw0.x).toBeCloseTo(0, 5);
        expect(yaw0.z).toBeCloseTo(-1, 5);
        const yawRight = minimapCameraUp(Math.PI / 2);
        expect(yawRight.x).toBeCloseTo(-1, 5);
        expect(yawRight.z).toBeCloseTo(0, 5);
    });
});
