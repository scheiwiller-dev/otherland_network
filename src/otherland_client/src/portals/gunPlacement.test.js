import { describe, expect, it } from 'vitest';
import {
    computeMobilePortalPlacement,
    facingUserRotation,
    normalizePortalWindow,
    placePortalGunShot,
    portalWindowWorldPosition,
    rotationFromNormal,
} from './gunPlacement.js';

describe('portal gun placement', () => {
    it('snaps to a wall hit within 2m and aligns to the surface normal', () => {
        const placed = placePortalGunShot({
            hit: { distance: 1.4, point: [0, 1.2, -1.4], normal: [0, 0, 1] },
            playerPosition: [0, 0, 0],
            forward: [0, 0, -1],
        });
        expect(placed.mode).toBe('wall');
        expect(placed.position[2]).toBeCloseTo(-1.36);
        expect(placed.rotation[1]).toBeCloseTo(0);
        expect(rotationFromNormal([1, 0, 0])[1]).toBeCloseTo(Math.PI / 2);
    });

    it('ignores a floor hit and uses the ground-snapped fallback', () => {
        const placed = placePortalGunShot({
            hit: { distance: 1.1, point: [0, 0, -1.1], normal: [0, 1, 0] },
            playerPosition: [0, 0, 0],
            forward: [0, 0, -1],
            groundY: 0,
            height: 2.2,
        });
        expect(placed.mode).toBe('air');
        expect(placed.position[1]).toBeCloseTo(1.1);
    });

    it('places an open-air portal in front of the camera when the rig is still at the origin', () => {
        const placed = computeMobilePortalPlacement({
            cameraPosition: [0, 1, -2.5],
            forward: [0, 0, -1],
            groundY: 0,
            hit: null,
            height: 2.2,
        });
        expect(placed.mode).toBe('air');
        expect(placed.position[2]).toBeLessThan(-2.5);
        expect(placed.position[2]).toBeCloseTo(-4.7);
        expect(placed.position[2]).not.toBeCloseTo(0);
    });

    it('falls back to a ground-snapped portal facing the user beyond 2m', () => {
        const placed = placePortalGunShot({
            hit: { distance: 3.5, point: [0, 1, -3.5], normal: [0, 0, 1] },
            playerPosition: [0, 0, 0],
            forward: [0, -0.8, -1],
            groundY: 0,
            height: 2.2,
        });
        expect(placed.mode).toBe('air');
        expect(placed.position[1]).toBeCloseTo(1.1);
        expect(placed.position[2]).toBeCloseTo(-2.2);
        expect(placed.rotation[0]).toBe(0);
        expect(facingUserRotation(placed.position, [0, 0, 0])[1]).toBeCloseTo(placed.rotation[1]);
    });
});

describe('portal window area', () => {
    it('defaults missing window fields and keeps explicit offsets', () => {
        expect(normalizePortalWindow({})).toEqual({
            windowWidth: 1.2,
            windowHeight: 2.2,
            windowOffset: [0, 0, 0],
        });
        const custom = normalizePortalWindow({
            windowWidth: 1.4,
            windowHeight: 2.4,
            windowOffsetX: 0.1,
            windowOffsetY: 0.2,
            windowOffsetZ: -0.05,
        });
        expect(custom.windowOffset).toEqual([0.1, 0.2, -0.05]);
        expect(portalWindowWorldPosition({
            position: [1, 2, 3],
            windowOffset: custom.windowOffset,
        })).toEqual([1.1, 2.2, 2.95]);
    });
});
