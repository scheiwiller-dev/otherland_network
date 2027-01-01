/**
 * Distance-based screen lifecycle so far-away billboards pause or unload.
 */

export const SCREEN_UNLOAD_HYSTERESIS = 6;

/**
 * Screen distance.
 * @param {number} cameraPosition
 * @param {number} screenPosition
 * @returns {*}
 */
export function screenDistance(cameraPosition, screenPosition) {
    const cx = Number(cameraPosition?.x ?? cameraPosition?.[0]) || 0;
    const cy = Number(cameraPosition?.y ?? cameraPosition?.[1]) || 0;
    const cz = Number(cameraPosition?.z ?? cameraPosition?.[2]) || 0;
    const sx = Number(screenPosition?.x ?? screenPosition?.[0]) || 0;
    const sy = Number(screenPosition?.y ?? screenPosition?.[1]) || 0;
    const sz = Number(screenPosition?.z ?? screenPosition?.[2]) || 0;
    const dx = cx - sx;
    const dy = cy - sy;
    const dz = cz - sz;
    return Math.hypot(dx, dy, dz);
}

/**
 * Keep a screen active while the visitor is inside the view radius.
 * Hysteresis prevents flicker at the boundary.
 */
export function nextScreenActive({
    distance,
    viewDistance,
    currentlyActive = false,
    hysteresis = SCREEN_UNLOAD_HYSTERESIS,
} = {}) {
    const radius = Number(viewDistance) > 0 ? Number(viewDistance) : 36;
    const slack = Number(hysteresis) >= 0 ? Number(hysteresis) : SCREEN_UNLOAD_HYSTERESIS;
    const dist = Number(distance);
    if (!Number.isFinite(dist)) return Boolean(currentlyActive);
    if (currentlyActive) return dist <= radius + slack;
    return dist <= radius;
}

/**
 * Lifecycle action.
 * @param {object} options Fields: active, playback, xrPresenting.
 * @returns {void}
 */
export function lifecycleAction({
    active,
    playback,
    xrPresenting = false,
} = {}) {
    if (!active) {
        return playback === 'video' ? 'pause' : 'unload';
    }
    if ((playback === 'iframe' || playback === 'embed') && xrPresenting) {
        return 'fallback';
    }
    return 'play';
}
