import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createHistory } from './history.js';
import {
    dropOriginFromBounds,
    dropPoseToSurface,
    findSurfaceYBelow,
    resetRotationPose,
    snapPoseToNearestEdge,
} from './alignment.js';

describe('scene editor alignment helpers', () => {
    it('drops a floating pose so the bounds bottom sits on the surface', () => {
        const pose = { position: [1, 2.4, -3], rotation: [0, 0.2, 0], scale: [1, 1, 1] };
        const bounds = { min: [0.5, 2.4, -3.5], max: [1.5, 3.2, -2.5] };
        const next = dropPoseToSurface(pose, bounds, 0.15);
        expect(next.position[1]).toBeCloseTo(0.15);
        expect(next.rotation).toEqual(pose.rotation);
    });

    it('falls back to Y = 0 when nothing is below the object', () => {
        const pose = { position: [0, 1.5, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
        const bounds = { min: [-0.5, 1.5, -0.5], max: [0.5, 2.5, 0.5] };
        const next = dropPoseToSurface(pose, bounds, 0);
        expect(next.position[1]).toBeCloseTo(0);
    });

    it('raycasts the surface below a mesh and ignores the selected root', () => {
        const floor = new THREE.Mesh(new THREE.BoxGeometry(8, 0.2, 8), new THREE.MeshBasicMaterial());
        floor.position.set(0, -0.1, 0);
        floor.updateMatrixWorld(true);
        const selected = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
        selected.position.set(0, 2, 0);
        selected.updateMatrixWorld(true);
        const bounds = { min: [-0.5, 1.5, -0.5], max: [0.5, 2.5, 0.5] };
        const surfaceY = findSurfaceYBelow({
            origin: dropOriginFromBounds(bounds),
            meshes: [floor, selected],
            ignoreRoot: selected,
            fallbackY: 0,
        });
        expect(surfaceY).toBeCloseTo(0, 1);
        floor.geometry.dispose();
        floor.material.dispose();
        selected.geometry.dispose();
        selected.material.dispose();
    });

    it('snaps to the nearest neighbouring edge and resets rotation', () => {
        const pose = { position: [0.2, 0, 0], rotation: [0.1, 0.4, -0.2], scale: [1, 1, 1] };
        const selected = { min: [-0.3, 0, -0.5], max: [0.7, 1, 0.5] };
        const neighbour = { min: [1.0, 0, -0.5], max: [2.0, 1, 0.5] };
        const snapped = snapPoseToNearestEdge(pose, selected, [neighbour]);
        expect(snapped.snapped).toBe(true);
        expect(snapped.pose.position[0]).toBeCloseTo(0.5);
        const reset = resetRotationPose(pose);
        expect(reset.rotation).toEqual([0, 0, 0]);
        expect(reset.position).toEqual(pose.position);
    });

    it('records alignment transforms on the undo/redo stack', () => {
        const history = createHistory({ limit: 10 });
        const before = { position: [0, 2, 0], rotation: [0, 0.5, 0], scale: [1, 1, 1] };
        const dropped = dropPoseToSurface(before, { min: [-0.5, 2, -0.5], max: [0.5, 3, 0.5] }, 0);
        history.push({ type: 'transform', khetId: 'chair', before, after: dropped });
        const undone = history.undo();
        expect(undone.before.position[1]).toBe(2);
        expect(undone.after.position[1]).toBeCloseTo(0);
        const redone = history.redo();
        expect(redone.after.position[1]).toBeCloseTo(0);
        const reset = resetRotationPose(before);
        history.push({ type: 'transform', khetId: 'chair', before, after: reset });
        expect(history.undo().after.rotation).toEqual([0, 0, 0]);
    });
});
