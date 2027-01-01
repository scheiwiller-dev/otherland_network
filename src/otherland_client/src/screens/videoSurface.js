/**
 * Direct video feeds rendered onto a 3D plane with THREE.VideoTexture.
 */
import * as THREE from 'three';

/**
 * Create screen video element.
 * @param {number} definition
 * @param {*} doc
 * @returns {*|null}
 */
export function createScreenVideoElement(definition, doc = globalThis.document) {
    if (!doc || typeof doc.createElement !== 'function') return null;
    const video = doc.createElement('video');
    video.crossOrigin = 'anonymous';
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.muted = definition?.muted !== false;
    video.defaultMuted = video.muted;
    video.loop = definition?.loop !== false;
    video.autoplay = definition?.autoplay !== false;
    video.preload = 'auto';
    video.controls = false;
    video.src = definition?.url || '';
    return video;
}

/**
 * Create video texture.
 * @param {*} video
 * @returns {*|null}
 */
export function createVideoTexture(video) {
    if (!video) return null;
    const texture = new THREE.VideoTexture(video);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    return texture;
}

/**
 * Play screen video.
 * @param {*} video
 * @returns {Promise<boolean>}
 */
export async function playScreenVideo(video) {
    if (!video || typeof video.play !== 'function') return false;
    try {
        await video.play();
        return true;
    } catch {
        return false;
    }
}

/**
 * Pause screen video.
 * @param {*} video
 * @returns {*}
 */
export function pauseScreenVideo(video) {
    if (!video || typeof video.pause !== 'function') return;
    try { video.pause(); } catch { /* ignore */ }
}

/**
 * Dispose screen video.
 * @param {*} video
 * @param {*} texture
 * @returns {void}
 */
export function disposeScreenVideo(video, texture) {
    pauseScreenVideo(video);
    if (video) {
        video.removeAttribute?.('src');
        try { video.load?.(); } catch { /* ignore */ }
        video.parentNode?.removeChild?.(video);
    }
    texture?.dispose?.();
}
