/**
 * Canvas fallback surface for VR, blocked embeds, and failed video playback.
 */
import * as THREE from 'three';

/**
 * Make fallback texture.
 * @param {object} options Fields: title, message, action.
 * @param {*} doc
 * @returns {void}
 */
export function makeFallbackTexture({
    title = 'Screen',
    message = 'Content unavailable',
    action = 'Open link',
} = {}, doc = globalThis.document) {
    if (!doc || typeof doc.createElement !== 'function') return null;
    const canvas = doc.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 576;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#0b141a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#3ee0c5';
    ctx.lineWidth = 10;
    ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32);
    ctx.fillStyle = '#e8fff8';
    ctx.font = '48px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(title || 'Screen').slice(0, 28), canvas.width / 2, 200);
    ctx.font = '32px sans-serif';
    ctx.fillStyle = '#b7d4cc';
    wrapText(ctx, String(message || ''), canvas.width / 2, 300, 860, 40);
    ctx.fillStyle = '#3ee0c5';
    ctx.font = '28px sans-serif';
    ctx.fillText(String(action || 'Open link'), canvas.width / 2, 460);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = String(text).split(/\s+/);
    let line = '';
    let cursor = y;
    for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width > maxWidth && line) {
            ctx.fillText(line, x, cursor);
            line = word;
            cursor += lineHeight;
        } else {
            line = next;
        }
    }
    if (line) ctx.fillText(line, x, cursor);
}
