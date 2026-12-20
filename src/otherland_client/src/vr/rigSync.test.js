import { describe, expect, it } from 'vitest';
import {
    applyRoomScaleDelta,
    avatarWorldFromPlayspace,
    computeHeadsetLocalDelta,
    createRigSyncState,
    playspaceOriginFromAvatar,
    rotateLocalXZByYaw,
    stepRoomScale,
    syncAvatarYaw,
    yawFromQuaternion,
} from './rigSync.js';

describe('room-scale XZ delta application', () => {
    it('ignores the first headset sample so session start does not jump', () => {
        const state = createRigSyncState();
        const step = stepRoomScale(state, {
            headsetLocal: { x: 0.25, z: -0.4 },
            headsetYaw: 0,
            bodyPosition: { x: 1, y: 1.2, z: 2 },
        });
        expect(step.localDelta).toEqual({ x: 0, z: 0 });
        expect(step.bodyPosition).toEqual({ x: 1, y: 1.2, z: 2 });
        expect(step.avatarLocal).toEqual({ x: 0.25, y: 0, z: -0.4 });
    });

    it('applies headset local XZ displacement to the avatar body', () => {
        const state = createRigSyncState();
        stepRoomScale(state, {
            headsetLocal: { x: 0, z: 0 },
            headsetYaw: 0,
            bodyPosition: { x: 0, y: 1, z: 0 },
        });

        const walked = stepRoomScale(state, {
            headsetLocal: { x: 0.3, z: -0.5 },
            headsetYaw: 0,
            bodyPosition: { x: 0, y: 1, z: 0 },
        });

        expect(walked.localDelta.x).toBeCloseTo(0.3);
        expect(walked.localDelta.z).toBeCloseTo(-0.5);
        expect(walked.bodyPosition.x).toBeCloseTo(0.3);
        expect(walked.bodyPosition.z).toBeCloseTo(-0.5);
        expect(walked.playspaceOrigin.x).toBeCloseTo(0);
        expect(walked.playspaceOrigin.z).toBeCloseTo(0);
        expect(walked.headsetWorld.x).toBeCloseTo(0.3);
        expect(walked.headsetWorld.z).toBeCloseTo(-0.5);
    });

    it('rotates local displacement by rig yaw before moving the body', () => {
        const yaw = Math.PI / 2;
        const world = rotateLocalXZByYaw({ x: 0, z: -1 }, yaw);
        expect(world.x).toBeCloseTo(-1);
        expect(world.z).toBeCloseTo(0);

        const moved = applyRoomScaleDelta({ x: 2, y: 1, z: 3 }, { x: 0, z: -0.4 }, yaw);
        expect(moved.x).toBeCloseTo(1.6);
        expect(moved.z).toBeCloseTo(3);
    });

    it('keeps playspace origin and headset world pose aligned after a walk', () => {
        const origin = playspaceOriginFromAvatar({ x: 4.2, y: 1, z: -1.5 }, { x: 0.2, z: -0.5 }, 0);
        expect(origin.x).toBeCloseTo(4.0);
        expect(origin.z).toBeCloseTo(-1.0);

        const headset = avatarWorldFromPlayspace(origin, { x: 0.2, z: -0.5 }, 0);
        expect(headset.x).toBeCloseTo(4.2);
        expect(headset.z).toBeCloseTo(-1.5);
        const localDelta = computeHeadsetLocalDelta({ x: 0.1, z: 0.1 }, { x: 0.4, z: -0.2 });
        expect(localDelta.x).toBeCloseTo(0.3);
        expect(localDelta.z).toBeCloseTo(-0.3);
    });
});

describe('avatar yaw sync', () => {
    it('extracts yaw from a headset quaternion and writes it onto the avatar', () => {
        const half = Math.SQRT1_2;
        const yaw = yawFromQuaternion({ x: 0, y: half, z: 0, w: half });
        expect(yaw).toBeCloseTo(Math.PI / 2);

        const state = createRigSyncState();
        stepRoomScale(state, {
            headsetLocal: { x: 0, z: 0 },
            headsetYaw: 0,
            bodyPosition: { x: 0, y: 1, z: 0 },
        });
        const turned = stepRoomScale(state, {
            headsetLocal: { x: 0, z: 0 },
            headsetYaw: Math.PI / 2,
            bodyPosition: { x: 0, y: 1, z: 0 },
        });
        expect(turned.avatarYaw).toBeCloseTo(Math.PI / 2);
        expect(syncAvatarYaw(0, Math.PI / 2, 1)).toBeCloseTo(Math.PI / 2);
        expect(syncAvatarYaw(0, Math.PI, 0.5)).toBeCloseTo(Math.PI / 2);
    });
});
