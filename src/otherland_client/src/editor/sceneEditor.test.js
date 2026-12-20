import { describe, expect, it } from 'vitest';
import {
    degreesToRadians,
    radiansToDegrees,
    serializeKhetTransform,
    snapValue,
    snapVec3,
    ROTATE_SNAP_DEG,
    TRANSLATE_SNAP,
} from '../khet/pose.js';

describe('scene editor transform helpers', () => {
    it('converts rotation between degrees and radians', () => {
        const radians = degreesToRadians([0, 90, 180]);
        expect(radians[0]).toBeCloseTo(0);
        expect(radians[1]).toBeCloseTo(Math.PI / 2);
        expect(radians[2]).toBeCloseTo(Math.PI);
        const degrees = radiansToDegrees(radians);
        expect(degrees[0]).toBeCloseTo(0);
        expect(degrees[1]).toBeCloseTo(90);
        expect(degrees[2]).toBeCloseTo(180);
    });

    it('snaps translation and rotation to the editor grid', () => {
        expect(snapValue(0.37, TRANSLATE_SNAP)).toBeCloseTo(0.25);
        expect(snapValue(0.38, TRANSLATE_SNAP)).toBeCloseTo(0.5);
        expect(snapVec3([0.12, 0.26, -0.4], TRANSLATE_SNAP)).toEqual([0, 0.25, -0.5]);
        expect(snapValue(22, ROTATE_SNAP_DEG)).toBe(15);
        expect(snapValue(23, ROTATE_SNAP_DEG)).toBe(30);
    });

    it('serializes khet transform metadata with default rotation', () => {
        expect(serializeKhetTransform({
            khetId: 'oak-1',
            position: [1, 2, 3],
            scale: [1, 1, 1],
        })).toEqual({
            khetId: 'oak-1',
            position: [1, 2, 3],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
        });

        expect(serializeKhetTransform(
            { khetId: 'oak-1', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
            { position: [4, 5, 6], rotation: [0, Math.PI / 2, 0], scale: [2, 2, 2] },
        )).toEqual({
            khetId: 'oak-1',
            position: [4, 5, 6],
            rotation: [0, Math.PI / 2, 0],
            scale: [2, 2, 2],
        });
    });
});
