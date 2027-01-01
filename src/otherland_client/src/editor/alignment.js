/**
 * Pure alignment math for the 3D Scene Editor.
 * Drop-to-floor, nearest-edge snap, and reset rotation all operate on
 * khet-space poses plus world-space axis-aligned bounds.
 */
import * as THREE from 'three';

const EPS = 1e-4;

export function cloneAlignmentPose(pose) {
    return {
        position: [...(pose?.position || [0, 0, 0])],
        rotation: [...(pose?.rotation || [0, 0, 0])],
        scale: [...(pose?.scale || [1, 1, 1])],
    };
}

export function boundsFromBox3(box) {
    return {
        min: [box.min.x, box.min.y, box.min.z],
        max: [box.max.x, box.max.y, box.max.z],
    };
}

export function dropPoseToSurface(pose, bounds, surfaceY = 0) {
    const next = cloneAlignmentPose(pose);
    const minY = Number(bounds?.min?.[1]);
    const target = Number.isFinite(surfaceY) ? surfaceY : 0;
    if (!Number.isFinite(minY)) return next;
    next.position[1] += target - minY;
    return next;
}

export function resetRotationPose(pose) {
    const next = cloneAlignmentPose(pose);
    next.rotation = [0, 0, 0];
    return next;
}

function gapCandidates(selected, other) {
    return [
        { axis: 0, delta: other.min[0] - selected.max[0] },
        { axis: 0, delta: other.max[0] - selected.min[0] },
        { axis: 2, delta: other.min[2] - selected.max[2] },
        { axis: 2, delta: other.max[2] - selected.min[2] },
    ];
}

function rangesOverlap(aMin, aMax, bMin, bMax, pad = 0.05) {
    return aMax + pad >= bMin && bMax + pad >= aMin;
}

/**
 * Snap the selected AABB flush to the nearest neighbouring edge on X or Z.
 * Prefers neighbours that already overlap on the other horizontal axis so
 * walls slide together instead of jumping to a distant object.
 */
export function snapPoseToNearestEdge(pose, selectedBounds, otherBounds = []) {
    const next = cloneAlignmentPose(pose);
    if (!selectedBounds || !otherBounds.length) return { pose: next, snapped: false };

    let best = null;
    for (const other of otherBounds) {
        if (!other?.min || !other?.max) continue;
        const overlapX = rangesOverlap(selectedBounds.min[0], selectedBounds.max[0], other.min[0], other.max[0]);
        const overlapZ = rangesOverlap(selectedBounds.min[2], selectedBounds.max[2], other.min[2], other.max[2]);
        for (const candidate of gapCandidates(selectedBounds, other)) {
            const abs = Math.abs(candidate.delta);
            if (abs < EPS) continue;
            const aligned = candidate.axis === 0 ? overlapZ : overlapX;
            const score = abs + (aligned ? 0 : 8);
            if (!best || score < best.score) {
                best = { ...candidate, score, abs };
            }
        }
    }

    if (!best) return { pose: next, snapped: false };
    next.position[best.axis] += best.delta;
    return { pose: next, snapped: true, axis: best.axis, delta: best.delta };
}

export function findSurfaceYBelow({
    origin,
    meshes = [],
    ignoreRoot = null,
    fallbackY = 0,
    raycaster = new THREE.Raycaster(),
} = {}) {
    const start = origin instanceof THREE.Vector3
        ? origin.clone()
        : new THREE.Vector3(origin?.[0] || 0, origin?.[1] || 0, origin?.[2] || 0);
    raycaster.set(start, new THREE.Vector3(0, -1, 0));
    raycaster.far = 200;
    const hits = raycaster.intersectObjects(meshes, true);
    for (const hit of hits) {
        if (ignoreRoot && isDescendant(hit.object, ignoreRoot)) continue;
        if (hit.point.y <= start.y + EPS) return hit.point.y;
    }
    return fallbackY;
}

function isDescendant(object, root) {
    let current = object;
    while (current) {
        if (current === root) return true;
        current = current.parent;
    }
    return false;
}

export function dropOriginFromBounds(bounds) {
    return new THREE.Vector3(
        (bounds.min[0] + bounds.max[0]) / 2,
        bounds.max[1] + 0.25,
        (bounds.min[2] + bounds.max[2]) / 2,
    );
}
