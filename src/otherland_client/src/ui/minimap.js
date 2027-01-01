/**
 * Live minimap zoom and camera orientation.
 * `.` zooms in (closer detail), `,` zooms out (wider range).
 */
import { lookState } from '../runtime/cameraController.js';
import { viewerState } from '../runtime/sceneContext.js';
import { setRadarRange } from './presenceRadar.js';

export const DEFAULT_MINIMAP_ZOOM = 25;
export const MIN_MINIMAP_ZOOM = 8;
export const MAX_MINIMAP_ZOOM = 80;
export const MINIMAP_ZOOM_STEP = 5;
export const MINIMAP_CANVAS_SIZE = 200;

let minimapZoom = DEFAULT_MINIMAP_ZOOM;

/**
 * Clamp minimap zoom.
 * @param {*} value
 * @returns {*}
 */
export function clampMinimapZoom(value) {
    const next = Number(value);
    if (!Number.isFinite(next)) return DEFAULT_MINIMAP_ZOOM;
    return Math.min(MAX_MINIMAP_ZOOM, Math.max(MIN_MINIMAP_ZOOM, next));
}

/**
 * Return minimap zoom.
 * @returns {*}
 */
export function getMinimapZoom() {
    return minimapZoom;
}

/**
 * Minimap zoom factor.
 * @param {*} zoom
 * @returns {*}
 */
export function minimapZoomFactor(zoom = minimapZoom) {
    return DEFAULT_MINIMAP_ZOOM / clampMinimapZoom(zoom);
}

/**
 * Format minimap zoom label.
 * @param {*} zoom
 * @returns {*}
 * Side effect: Calls a canister actor.
 */
export function formatMinimapZoomLabel(zoom = minimapZoom) {
    const clamped = clampMinimapZoom(zoom);
    const factor = minimapZoomFactor(clamped);
    const range = Math.round(clamped);
    return `${factor.toFixed(1)}x · ${range}m`;
}

/** Player-forward as the top-down camera up vector so the map matches radar heading. */
export function minimapCameraUp(yaw = 0) {
    const angle = Number(yaw) || 0;
    return {
        x: -Math.sin(angle),
        y: 0,
        z: -Math.cos(angle),
    };
}

/**
 * Apply minimap zoom.
 * @param {*} camera
 * @param {*} zoom
 * @returns {*}
 */
export function applyMinimapZoom(camera = viewerState.miniMapCamera, zoom = minimapZoom) {
    const next = clampMinimapZoom(zoom);
    minimapZoom = next;
    if (camera) {
        camera.left = -next;
        camera.right = next;
        camera.top = next;
        camera.bottom = -next;
        camera.updateProjectionMatrix?.();
    }
    setRadarRange(next);
    updateMinimapChrome();
    return next;
}

/**
 * Zoom minimap.
 * @param {number} direction
 * @returns {*}
 */
export function zoomMinimap(direction) {
    const delta = direction === 'in' ? -MINIMAP_ZOOM_STEP : MINIMAP_ZOOM_STEP;
    return applyMinimapZoom(viewerState.miniMapCamera, minimapZoom + delta);
}

/**
 * Apply minimap camera pose.
 * @param {*} camera
 * @param {Array} playerPos
 * @param {number} baseY
 * @param {*} yaw
 * @returns {*}
 */
export function applyMinimapCameraPose(camera, playerPos, baseY, yaw = lookState.yaw) {
    if (!camera || !playerPos) return;
    const up = minimapCameraUp(yaw);
    camera.up.set(up.x, up.y, up.z);
    camera.position.set(playerPos.x, baseY + 2.5, playerPos.z);
    camera.lookAt(playerPos.x, baseY, playerPos.z);
}

function updateMinimapChrome() {
    if (typeof document === 'undefined') return;
    const label = document.getElementById('map-zoom-label');
    if (label) label.textContent = formatMinimapZoomLabel(minimapZoom);
}

/**
 * Initialize minimap hud.
 * @returns {void}
 */
export function initMinimapHud() {
    applyMinimapZoom(viewerState.miniMapCamera, minimapZoom);
}
