/**
 * Client-side image validation, resize, and compression for custom maps.
 * Longest side is capped at 1024px. Prefers WebP, falls back to JPEG.
 */

export const MAX_IMAGE_EDGE = 1024;
export const MAX_INPUT_BYTES = 12 * 1024 * 1024;
export const MAX_OUTPUT_BYTES = 1.5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

/**
 * File extension.
 * @param {string} name
 * @returns {*}
 */
export function fileExtension(name = '') {
    const match = String(name).toLowerCase().match(/\.([a-z0-9]+)$/);
    return match ? match[1] : '';
}

/**
 * Mime from name.
 * @param {string} name
 * @param {string} fallback
 * @returns {string}
 */
export function mimeFromName(name = '', fallback = '') {
    const ext = fileExtension(name);
    if (ext === 'png') return 'image/png';
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    if (ext === 'webp') return 'image/webp';
    if (ext === 'gif') return 'image/gif';
    return fallback;
}

/**
 * Validate image file.
 * @param {*} file
 * @returns {object}
 */
export function validateImageFile(file) {
    if (!file) return { ok: false, error: 'Choose a PNG, JPG, WebP, or GIF image.' };
    const mime = String(file.type || mimeFromName(file.name) || '').toLowerCase();
    const allowed = ALLOWED_IMAGE_TYPES.includes(mime)
        || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(fileExtension(file.name));
    if (!allowed) {
        return { ok: false, error: 'That file is not a supported image. Use PNG, JPG, WebP, or GIF.' };
    }
    const size = Number(file.size);
    if (Number.isFinite(size) && size > MAX_INPUT_BYTES) {
        return { ok: false, error: 'That image is larger than 12 MB. Choose a smaller file.' };
    }
    return { ok: true, mime: mime || mimeFromName(file.name, 'image/png') };
}

/**
 * Compute target size.
 * @param {number} width
 * @param {number} height
 * @param {*} maxEdge
 * @returns {object}
 */
export function computeTargetSize(width, height, maxEdge = MAX_IMAGE_EDGE) {
    const w = Math.max(1, Math.round(Number(width) || 1));
    const h = Math.max(1, Math.round(Number(height) || 1));
    const longest = Math.max(w, h);
    if (longest <= maxEdge) return { width: w, height: h, scaled: false };
    const scale = maxEdge / longest;
    return {
        width: Math.max(1, Math.round(w * scale)),
        height: Math.max(1, Math.round(h * scale)),
        scaled: true,
    };
}

function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve) => {
        if (typeof canvas.convertToBlob === 'function') {
            canvas.convertToBlob({ type, quality }).then(resolve).catch(() => resolve(null));
            return;
        }
        if (typeof canvas.toBlob === 'function') {
            canvas.toBlob((blob) => resolve(blob), type, quality);
            return;
        }
        resolve(null);
    });
}

async function blobToBytes(blob) {
    if (!blob) return null;
    if (blob instanceof Uint8Array) return blob;
    const buffer = await blob.arrayBuffer();
    return new Uint8Array(buffer);
}

async function decodeImage(file) {
    if (typeof createImageBitmap === 'function') {
        try {
            return await createImageBitmap(file);
        } catch {
            /* fall through to HTML image */
        }
    }
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
        throw new Error('Image decoding is not available.');
    }
    const url = URL.createObjectURL(file);
    try {
        const image = await new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Could not read that image.'));
            img.src = url;
        });
        return image;
    } finally {
        URL.revokeObjectURL(url);
    }
}

function drawToCanvas(source, width, height) {
    let canvas;
    if (typeof OffscreenCanvas !== 'undefined') {
        canvas = new OffscreenCanvas(width, height);
    } else if (typeof document !== 'undefined') {
        canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
    } else {
        throw new Error('Canvas is not available to compress this image.');
    }
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source, 0, 0, width, height);
    return canvas;
}

/**
 * Resize and compress a user image.
 * Returns `{ bytes, mime, filename, width, height }`.
 */
export async function compressImageFile(file, { maxEdge = MAX_IMAGE_EDGE } = {}) {
    const valid = validateImageFile(file);
    if (!valid.ok) {
        const error = new Error(valid.error);
        error.code = 'invalid-image';
        throw error;
    }
    const source = await decodeImage(file);
    const srcW = source.width || source.naturalWidth;
    const srcH = source.height || source.naturalHeight;
    const target = computeTargetSize(srcW, srcH, maxEdge);
    const canvas = drawToCanvas(source, target.width, target.height);
    if (typeof source.close === 'function') source.close();

    let blob = await canvasToBlob(canvas, 'image/webp', 0.82);
    let mime = 'image/webp';
    if (!blob || blob.size === 0 || (blob.type && blob.type !== 'image/webp')) {
        blob = await canvasToBlob(canvas, 'image/jpeg', 0.85);
        mime = 'image/jpeg';
    }
    if (!blob) {
        throw new Error('Could not compress that image in this browser.');
    }
    if (blob.size > MAX_OUTPUT_BYTES) {
        blob = await canvasToBlob(canvas, mime === 'image/webp' ? 'image/webp' : 'image/jpeg', 0.7);
    }
    if (!blob || blob.size > MAX_OUTPUT_BYTES) {
        const error = new Error('The compressed image is still too large. Try a simpler picture.');
        error.code = 'image-too-large';
        throw error;
    }
    const bytes = await blobToBytes(blob);
    const base = String(file.name || 'image').replace(/\.[^.]+$/, '');
    const ext = mime === 'image/webp' ? 'webp' : 'jpg';
    return {
        bytes,
        mime,
        filename: `${base}.${ext}`,
        width: target.width,
        height: target.height,
    };
}

/**
 * Texture from image bytes.
 * @param {Array} bytes
 * @param {string} mime
 * @returns {Promise<*>}
 */
export async function textureFromImageBytes(bytes, mime = 'image/webp') {
    const THREE = await import('three');
    const blob = new Blob([bytes], { type: mime || 'image/webp' });
    const url = URL.createObjectURL(blob);
    try {
        const loader = new THREE.TextureLoader();
        const texture = await new Promise((resolve, reject) => {
            loader.load(url, resolve, undefined, reject);
        });
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.needsUpdate = true;
        texture.userData.otherlandOwned = true;
        return texture;
    } finally {
        URL.revokeObjectURL(url);
    }
}
