/**
 * UV repeat / offset / auto-tile helpers.
 * Auto-tile scales repeat with world size so stretching a wall adds tiles
 * instead of stretching the existing ones.
 */

export const DEFAULT_UV = {
    repeatX: 1,
    repeatY: 1,
    offsetX: 0,
    offsetY: 0,
    rotation: 0,
    autoTile: false,
};

function finite(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

export function normalizeUv(uv = {}) {
    return {
        repeatX: Math.max(0.01, finite(uv.repeatX, DEFAULT_UV.repeatX)),
        repeatY: Math.max(0.01, finite(uv.repeatY, DEFAULT_UV.repeatY)),
        offsetX: finite(uv.offsetX, DEFAULT_UV.offsetX),
        offsetY: finite(uv.offsetY, DEFAULT_UV.offsetY),
        rotation: finite(uv.rotation, DEFAULT_UV.rotation),
        autoTile: Boolean(uv.autoTile),
    };
}

function axisScale(scale, index) {
    const s = Array.isArray(scale) ? Number(scale[index]) : Number(scale);
    return Number.isFinite(s) && s !== 0 ? Math.abs(s) : 1;
}

/**
 * Object-scale factors used by auto-tile.
 * Stretching a wall 3× on X adds 3× as many tiles instead of stretching them.
 * Starter Kit meshes already author UVs in metres, so scale 1 stays 1 tile per metre.
 */
export function worldTileSize(_originalSize = [1, 1, 1], scale = [1, 1, 1]) {
    const x = axisScale(scale, 0);
    const y = axisScale(scale, 1);
    const z = axisScale(scale, 2);
    return { x, y: y >= z ? y : z };
}

export function measureUvSpan(root) {
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    if (root && typeof root.traverse === 'function') {
        root.traverse((child) => {
            const uv = child?.geometry?.attributes?.uv;
            if (!uv) return;
            for (let i = 0; i < uv.count; i += 1) {
                const u = uv.getX(i);
                const v = uv.getY(i);
                if (u < minU) minU = u;
                if (u > maxU) maxU = u;
                if (v < minV) minV = v;
                if (v > maxV) maxV = v;
            }
        });
    }
    const spanU = Number.isFinite(maxU - minU) && maxU > minU ? maxU - minU : 1;
    const spanV = Number.isFinite(maxV - minV) && maxV > minV ? maxV - minV : 1;
    return {
        u: spanU,
        v: spanV,
        minU: Number.isFinite(minU) ? minU : 0,
        minV: Number.isFinite(minV) ? minV : 0,
    };
}

export function computeUvRepeat({
    uv = DEFAULT_UV,
    originalSize = [1, 1, 1],
    scale = [1, 1, 1],
    uvSpan = null,
    fitOnce = false,
} = {}) {
    const normalized = normalizeUv(uv);
    let repeatX = normalized.repeatX;
    let repeatY = normalized.repeatY;
    if (fitOnce && uvSpan) {
        repeatX /= Math.max(uvSpan.u || 1, 0.001);
        repeatY /= Math.max(uvSpan.v || 1, 0.001);
    }
    if (!normalized.autoTile) {
        return { repeatX, repeatY };
    }
    const world = worldTileSize(originalSize, scale);
    return {
        repeatX: repeatX * world.x,
        repeatY: repeatY * world.y,
    };
}

export function applyUvToTexture(texture, uv, extras = {}) {
    if (!texture) return texture;
    const normalized = normalizeUv(uv);
    const repeat = computeUvRepeat({ uv: normalized, ...extras });
    if (extras.clamp) {
        texture.wrapS = 1001;
        texture.wrapT = 1001;
    } else {
        texture.wrapS = 1000;
        texture.wrapT = 1000;
    }
    if (typeof texture.repeat?.set === 'function') {
        texture.repeat.set(repeat.repeatX, repeat.repeatY);
    }
    let offsetX = normalized.offsetX;
    let offsetY = normalized.offsetY;
    if (extras.fitOnce && extras.uvSpan) {
        offsetX += -(extras.uvSpan.minU || 0) * repeat.repeatX;
        offsetY += -(extras.uvSpan.minV || 0) * repeat.repeatY;
    }
    if (typeof texture.offset?.set === 'function') {
        texture.offset.set(offsetX, offsetY);
    }
    if (normalized.rotation) {
        const span = extras.uvSpan;
        const cx = span ? (span.u || 1) / 2 : 0.5;
        const cy = span ? (span.v || 1) / 2 : 0.5;
        texture.center?.set?.(cx, cy);
    } else {
        texture.center?.set?.(0, 0);
    }
    texture.rotation = (normalized.rotation * Math.PI) / 180;
    texture.needsUpdate = true;
    return texture;
}
