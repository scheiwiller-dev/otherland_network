/**
 * Interaction points stay on each scene object for proximity, click, and
 * raycast use. Newly placed objects start with zero points. Visible marker
 * spheres are editor-only and are not created here.
 */
import { serializeInteractionPointList } from '../interactions/definition.js';

export const DEFAULT_INTERACTION_POINTS = [];

export function cloneInteractionPoints(points = DEFAULT_INTERACTION_POINTS) {
    return serializeInteractionPointList(Array.isArray(points) ? points : []);
}

export function ensureKhetInteractionPoints(khet, { isAvatar = false } = {}) {
    if (!khet || isAvatar || !khet.khetId) return [];
    if (!Array.isArray(khet.interactionPoints)) khet.interactionPoints = [];
    khet.interactionPoints = cloneInteractionPoints(khet.interactionPoints);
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
        if (child?.userData?.interactionMarker) markers.push(child);
    });
    return markers;
}
