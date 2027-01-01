import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
    applyObliqueNearPlane,
    computeVirtualCameraTransform,
    createCrossingTracker,
    destinationClipPlaneCameraSpace,
    detectPortalCrossing,
    nextPortalOpenState,
    portalMatrixFromPose,
    transformPoseThroughPortal,
} from './portalMath.js';

function poseMatrix(position, rotation = [0, 0, 0]) {
    return portalMatrixFromPose({ position, rotation });
}

function cameraMatrix(position, lookAt) {
    const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 100);
    camera.position.set(...position);
    camera.lookAt(...lookAt);
    camera.updateMatrixWorld(true);
    return camera.matrixWorld.clone();
}

describe('portal math', () => {
    it('places the virtual camera at the destination with a 180° portal flip', () => {
        const src = poseMatrix([0, 1.5, 0]);
        const dst = poseMatrix([10, 1.5, 0]);
        const cam = cameraMatrix([0, 1.5, 3], [0, 1.5, 0]);

        const virt = computeVirtualCameraTransform(cam, src, dst);
        const virtPos = new THREE.Vector3().setFromMatrixPosition(virt);

        expect(virtPos.x).toBeCloseTo(10, 5);
        expect(virtPos.y).toBeCloseTo(1.5, 5);
        expect(virtPos.z).toBeCloseTo(-3, 5);

        const roundTrip = computeVirtualCameraTransform(virt, dst, src);
        const back = new THREE.Vector3().setFromMatrixPosition(roundTrip);
        expect(back.x).toBeCloseTo(0, 5);
        expect(back.y).toBeCloseTo(1.5, 5);
        expect(back.z).toBeCloseTo(3, 5);
    });

    it('rewrites the projection matrix so a clip-plane point lands on the near plane', () => {
        const camera = new THREE.PerspectiveCamera(75, 1.5, 0.1, 200);
        camera.position.set(0, 0, 4);
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld(true);
        camera.updateProjectionMatrix();

        const dst = poseMatrix([0, 0, 0]);
        const clip = destinationClipPlaneCameraSpace(dst, camera.matrixWorld);
        expect(clip.w).toBeLessThan(0);

        const before = camera.projectionMatrix.elements[10];
        applyObliqueNearPlane(camera.projectionMatrix, clip);
        expect(camera.projectionMatrix.elements[10]).not.toBe(before);

        const onPlane = new THREE.Vector3(0, 0, 0).applyMatrix4(camera.matrixWorldInverse);
        const clipPos = new THREE.Vector4(onPlane.x, onPlane.y, onPlane.z, 1).applyMatrix4(camera.projectionMatrix);
        expect(clipPos.z / clipPos.w).toBeCloseTo(-1, 4);
    });

    it('detects a bounded signed-distance crossing from either side', () => {
        const portal = poseMatrix([0, 1, 0]);
        const through = detectPortalCrossing(
            { x: 0, y: 1, z: 0.4 },
            { x: 0, y: 1, z: -0.4 },
            portal,
            2,
            2.4,
        );
        expect(through.crossed).toBe(true);
        expect(through.prevSide).toBe(1);
        expect(through.currSide).toBe(-1);
        expect(through.hitWorld[2]).toBeCloseTo(0, 5);

        const reverse = detectPortalCrossing(
            { x: 0.1, y: 1.1, z: -0.3 },
            { x: 0.1, y: 1.1, z: 0.3 },
            portal,
            2,
            2.4,
        );
        expect(reverse.crossed).toBe(true);
        expect(reverse.prevSide).toBe(-1);
        expect(reverse.currSide).toBe(1);

        const miss = detectPortalCrossing(
            { x: 3, y: 1, z: 0.4 },
            { x: 3, y: 1, z: -0.4 },
            portal,
            2,
            2.4,
        );
        expect(miss.crossed).toBe(false);

        const noCross = detectPortalCrossing(
            { x: 0, y: 1, z: 0.8 },
            { x: 0, y: 1, z: 0.2 },
            portal,
            2,
            2.4,
        );
        expect(noCross.crossed).toBe(false);
    });

    it('suppresses double-triggers with cooldown and side-sign tracking', () => {
        const tracker = createCrossingTracker({ cooldownMs: 300 });
        const crossing = { crossed: true, currSide: -1 };
        expect(tracker.consider('door-a', crossing, 1000)).toBe(true);
        expect(tracker.consider('door-a', crossing, 1100)).toBe(false);
        expect(tracker.consider('door-a', { crossed: true, currSide: -1 }, 1400)).toBe(false);
        expect(tracker.consider('door-a', { crossed: true, currSide: 1 }, 1400)).toBe(true);
    });

    it('teleports pose and velocity through a linked portal pair', () => {
        const src = poseMatrix([0, 0, 0]);
        const dst = poseMatrix([6, 0, -2], [0, Math.PI / 2, 0]);
        const quat = new THREE.Quaternion();
        const moved = transformPoseThroughPortal(
            { x: 0.2, y: 1.6, z: 0.5 },
            quat,
            src,
            dst,
            { x: 0, y: 0, z: -2 },
        );

        const expected = computeVirtualCameraTransform(
            new THREE.Matrix4().compose(
                new THREE.Vector3(0.2, 1.6, 0.5),
                quat,
                new THREE.Vector3(1, 1, 1),
            ),
            src,
            dst,
        );
        const expectedPos = new THREE.Vector3().setFromMatrixPosition(expected);
        expect(moved.position.x).toBeCloseTo(expectedPos.x, 5);
        expect(moved.position.y).toBeCloseTo(expectedPos.y, 5);
        expect(moved.position.z).toBeCloseTo(expectedPos.z, 5);
        expect(moved.velocity.length()).toBeCloseTo(2, 5);

        const back = transformPoseThroughPortal(moved.position, moved.quaternion, dst, src);
        expect(back.position.x).toBeCloseTo(0.2, 4);
        expect(back.position.y).toBeCloseTo(1.6, 4);
        expect(back.position.z).toBeCloseTo(0.5, 4);
    });

    it('opens inside openRange and stays open until closeRange', () => {
        expect(nextPortalOpenState({ currentlyOpen: false, distance: 7.5, openRange: 8, closeRange: 10 })).toBe(true);
        expect(nextPortalOpenState({ currentlyOpen: false, distance: 8.5, openRange: 8, closeRange: 10 })).toBe(false);
        expect(nextPortalOpenState({ currentlyOpen: true, distance: 9.2, openRange: 8, closeRange: 10 })).toBe(true);
        expect(nextPortalOpenState({ currentlyOpen: true, distance: 10.4, openRange: 8, closeRange: 10 })).toBe(false);
    });
});
