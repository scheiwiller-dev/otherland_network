import { describe, expect, it } from 'vitest';
import {
    DEFAULT_RADAR_RANGE,
    filterRadarEntities,
    projectToRadar,
    radarOverlayLayout,
} from './presenceRadar.js';

describe('presence radar math', () => {
    const player = { x: 0, y: 1.6, z: 0 };
    const range = 40;
    const radius = 80;

    it('projects a target in front of yaw 0 toward the top of the radar', () => {
        const projected = projectToRadar(player, 0, { x: 0, y: 1.6, z: -10 }, range, radius);
        expect(projected.x).toBeCloseTo(0, 5);
        expect(projected.y).toBeLessThan(0);
        expect(projected.forward).toBeCloseTo(10, 5);
        expect(projected.visible).toBe(true);
    });

    it('projects right, left, and behind targets relative to yaw', () => {
        const right = projectToRadar(player, 0, { x: 10, y: 0, z: 0 }, range, radius);
        expect(right.x).toBeGreaterThan(0);
        expect(right.y).toBeCloseTo(0, 5);

        const left = projectToRadar(player, 0, { x: -10, y: 0, z: 0 }, range, radius);
        expect(left.x).toBeLessThan(0);
        expect(left.y).toBeCloseTo(0, 5);

        const behind = projectToRadar(player, 0, { x: 0, y: 0, z: 10 }, range, radius);
        expect(behind.x).toBeCloseTo(0, 5);
        expect(behind.y).toBeGreaterThan(0);
        expect(behind.forward).toBeCloseTo(-10, 5);
    });

    it('rotates projections with player yaw', () => {
        const yaw = Math.PI / 2;
        const projected = projectToRadar(player, yaw, { x: -10, y: 0, z: 0 }, range, radius);
        expect(projected.forward).toBeCloseTo(10, 5);
        expect(projected.x).toBeCloseTo(0, 5);
        expect(projected.y).toBeLessThan(0);
    });

    it('clamps out-of-range targets to the radar edge', () => {
        const projected = projectToRadar(player, 0, { x: 0, y: 0, z: -80 }, range, radius);
        expect(projected.clamped).toBe(true);
        expect(projected.visible).toBe(false);
        expect(Math.hypot(projected.x, projected.y)).toBeCloseTo(radius, 5);
    });

    it('filters self markers and entities beyond radar range', () => {
        const filtered = filterRadarEntities([
            { id: 'me', kind: 'self', position: { x: 0, y: 0, z: 0 } },
            { id: 'near', kind: 'user', position: { x: 4, y: 0, z: -3 } },
            { id: 'portal', kind: 'portal', position: { x: 0, y: 0, z: -12 } },
            { id: 'far', kind: 'replicant', position: { x: 0, y: 0, z: -DEFAULT_RADAR_RANGE - 5 } },
        ], player, DEFAULT_RADAR_RANGE);

        expect(filtered.map((entry) => entry.id)).toEqual(['near', 'portal']);
    });

    it('keeps friend markers distinct from other radar kinds', () => {
        const filtered = filterRadarEntities([
            { id: 'friend', kind: 'friend', position: { x: 3, y: 0, z: -2 } },
            { id: 'player', kind: 'user', position: { x: -4, y: 0, z: -1 } },
        ], player, DEFAULT_RADAR_RANGE);
        expect(filtered.map((entry) => entry.kind)).toEqual(['friend', 'user']);
    });

    it('centers the radar overlay on the minimap canvas', () => {
        const layout = radarOverlayLayout({ mapSize: 200 });
        expect(layout.left).toBe(0);
        expect(layout.top).toBe(0);
        expect(layout.width).toBe(200);
        expect(layout.height).toBe(200);
        expect(layout.centerX).toBe(100);
        expect(layout.centerY).toBe(100);
        expect(layout.radius).toBe(100);
    });
});

