import { describe, expect, it, vi } from 'vitest';
import {
    adjustGrabDistance,
    adjustGrabYaw,
    applyGrabPose,
    captureGrabOffset,
    createVrGrab,
    scaleFromFactor,
    twoHandScaleFactor,
} from './vrGrab.js';

describe('VR grab math', () => {
    it('preserves the grab offset when the controller translates without rotating', () => {
        const grab = captureGrabOffset({
            controllerPosition: { x: 0, y: 1.2, z: 0 },
            controllerQuaternion: { x: 0, y: 0, z: 0, w: 1 },
            objectPosition: { x: 0.1, y: 1.2, z: -0.8 },
            objectQuaternion: { x: 0, y: 0, z: 0, w: 1 },
        });
        expect(grab.offset.x).toBeCloseTo(0.1);
        expect(grab.offset.z).toBeCloseTo(-0.8);
        expect(grab.distance).toBeCloseTo(Math.hypot(0.1, 0.8));

        const moved = applyGrabPose({
            controllerPosition: { x: 0.4, y: 1.2, z: 0.2 },
            controllerQuaternion: { x: 0, y: 0, z: 0, w: 1 },
            grab,
            distance: grab.distance,
        });
        expect(moved.position.x).toBeCloseTo(0.5);
        expect(moved.position.y).toBeCloseTo(1.2);
        expect(moved.position.z).toBeCloseTo(-0.6);
    });

    it('adjusts grab distance and yaw from thumbstick input', () => {
        expect(adjustGrabDistance(1, -1, 0.5)).toBeCloseTo(1.7);
        expect(adjustGrabDistance(0.2, 1, 0.5)).toBeCloseTo(0.15);
        expect(adjustGrabYaw(0, 1, 0.5)).toBeCloseTo(0.9);

        const grab = captureGrabOffset({
            controllerPosition: { x: 0, y: 0, z: 0 },
            objectPosition: { x: 0, y: 0, z: -1 },
        });
        const farther = applyGrabPose({
            controllerPosition: { x: 0, y: 0, z: 0 },
            grab,
            distance: 2,
        });
        expect(farther.position.z).toBeCloseTo(-2);
    });

    it('scales proportionally from two-hand controller distance', () => {
        expect(twoHandScaleFactor(0.4, 0.8)).toBeCloseTo(2);
        expect(twoHandScaleFactor(0, 1)).toBe(1);
        expect(scaleFromFactor({ x: 1, y: 2, z: 0.5 }, 2)).toEqual({ x: 2, y: 4, z: 1 });
    });

    it('invokes the release commit callback with the grabbed khet and before pose', async () => {
        const onCommit = vi.fn(async () => true);
        const grabber = createVrGrab({ onCommit });
        grabber.begin({
            khetId: 'oak-1',
            handedness: 'right',
            controllerPosition: { x: 0, y: 1, z: 0 },
            objectPosition: { x: 0, y: 1, z: -1 },
            beforePose: { position: [0, 1, -1], rotation: [0, 0, 0], scale: [1, 1, 1] },
        });
        expect(grabber.getState().active).toBe(true);
        const payload = grabber.release();
        await Promise.resolve();
        expect(onCommit).toHaveBeenCalledTimes(1);
        expect(payload.khetId).toBe('oak-1');
        expect(payload.beforePose.position).toEqual([0, 1, -1]);
        expect(grabber.getState().active).toBe(false);
    });
});
