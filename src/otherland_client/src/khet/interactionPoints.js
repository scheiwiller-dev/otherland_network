/**
 * Interaction points stay on each scene object for proximity, click, and
 * raycast use. Visible red marker spheres are not added to the mesh.
 */

export const DEFAULT_INTERACTION_POINTS = [
    {
        position: [-1, 1, -1],
        type: 'edit',
        content: { property: 'color', value: 'red' },
        action: 'editProperty',
    },
    {
        position: [1, 1, 1],
        type: 'pickup',
        content: null,
        action: 'pickupObject',
    },
];

export function cloneInteractionPoints(points = DEFAULT_INTERACTION_POINTS) {
    return (Array.isArray(points) ? points : DEFAULT_INTERACTION_POINTS).map((point) => ({
        position: [...(point.position || [0, 0, 0])],
        type: point.type,
        content: point.content == null ? null : { ...point.content },
        action: point.action,
    }));
}

export function ensureKhetInteractionPoints(khet, { isAvatar = false } = {}) {
    if (!khet || isAvatar || !khet.khetId) return [];
    if (!Array.isArray(khet.interactionPoints) || khet.interactionPoints.length === 0) {
        khet.interactionPoints = cloneInteractionPoints(DEFAULT_INTERACTION_POINTS);
    }
    return khet.interactionPoints;
}

/** Attach interaction data without creating visible marker meshes. */
export function attachInteractionPoints(object, khet, { isAvatar = false } = {}) {
    const points = ensureKhetInteractionPoints(khet, { isAvatar });
    if (object?.userData) {
        object.userData.interactionPoints = points;
    }
    return points;
}

export function visibleInteractionMarkers(object) {
    const markers = [];
    if (!object || typeof object.traverse !== 'function') return markers;
    object.traverse((child) => {
        if (!child?.isMesh || child === object) return;
        const color = child.material?.color;
        const isRed = color && typeof color.getHex === 'function' && color.getHex() === 0xff0000;
        const radius = child.geometry?.parameters?.radius;
        if (isRed && radius != null && radius <= 0.15) markers.push(child);
    });
    return markers;
}
