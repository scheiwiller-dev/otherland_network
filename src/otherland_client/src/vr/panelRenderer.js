/**
 * Canvas-backed VR panel renderer.
 * Draws a dark-glass UI onto a CanvasTexture mesh and keeps a hit-region list
 * so laser UV coordinates map to buttons without DOM cloning or HTMLMesh.
 */
import * as THREE from 'three';

export const PANEL_LOGICAL_WIDTH = 1024;
export const PANEL_LOGICAL_HEIGHT = 680;
export const PANEL_PIXEL_RATIO = 2;
export const PANEL_WORLD_WIDTH = 1.18;
export const PANEL_WORLD_HEIGHT = 0.78;

const COLORS = {
    glass: 'rgba(10, 14, 22, 0.92)',
    glassEdge: 'rgba(140, 190, 220, 0.35)',
    tab: 'rgba(28, 38, 54, 0.95)',
    tabActive: 'rgba(46, 92, 128, 0.98)',
    button: 'rgba(36, 52, 72, 0.96)',
    buttonHover: 'rgba(62, 118, 158, 0.98)',
    buttonActive: 'rgba(54, 132, 112, 0.98)',
    buttonDisabled: 'rgba(42, 46, 54, 0.9)',
    text: '#e8eef6',
    muted: '#9aabbd',
    disabledText: '#8b939e',
    noticeBg: 'rgba(48, 28, 18, 0.94)',
    noticeEdge: 'rgba(232, 168, 96, 0.7)',
    scrollTrack: 'rgba(255,255,255,0.08)',
    scrollThumb: 'rgba(160, 210, 240, 0.7)',
};

export function uvToPixel(uv, width = PANEL_LOGICAL_WIDTH, height = PANEL_LOGICAL_HEIGHT) {
    const u = Number(uv?.x);
    const v = Number(uv?.y);
    if (!Number.isFinite(u) || !Number.isFinite(v)) return null;
    return {
        x: u * width,
        y: (1 - v) * height,
    };
}

export function pointInRect(point, rect) {
    if (!point || !rect) return false;
    return point.x >= rect.x
        && point.x <= rect.x + rect.w
        && point.y >= rect.y
        && point.y <= rect.y + rect.h;
}

export function hitRegionAt(uv, regions = [], size = {}) {
    const pixel = uvToPixel(uv, size.width || PANEL_LOGICAL_WIDTH, size.height || PANEL_LOGICAL_HEIGHT);
    if (!pixel) return null;
    for (let i = regions.length - 1; i >= 0; i -= 1) {
        const region = regions[i];
        if (pointInRect(pixel, region.rect)) return region;
    }
    return null;
}

export function clampScrollOffset(offset, contentHeight, viewHeight) {
    const max = Math.max(0, (contentHeight || 0) - (viewHeight || 0));
    const value = Number(offset) || 0;
    return Math.min(max, Math.max(0, value));
}

function createCanvas(width, height) {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        return canvas;
    }
    if (typeof OffscreenCanvas === 'function') {
        return new OffscreenCanvas(width, height);
    }
    return null;
}

function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

function bendPanelGeometry(geometry, curve = 0.08) {
    const position = geometry.attributes.position;
    const half = PANEL_WORLD_WIDTH / 2;
    for (let i = 0; i < position.count; i += 1) {
        const x = position.getX(i);
        const t = x / half;
        position.setZ(i, -curve * t * t);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    return geometry;
}

export function createPanelRenderer({
    width = PANEL_LOGICAL_WIDTH,
    height = PANEL_LOGICAL_HEIGHT,
    pixelRatio = PANEL_PIXEL_RATIO,
} = {}) {
    const canvas = createCanvas(width * pixelRatio, height * pixelRatio);
    const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (ctx) {
        ctx.scale(pixelRatio, pixelRatio);
    }

    const texture = canvas ? new THREE.CanvasTexture(canvas) : null;
    if (texture) {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 8;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
    }

    const geometry = bendPanelGeometry(new THREE.PlaneGeometry(PANEL_WORLD_WIDTH, PANEL_WORLD_HEIGHT, 28, 1));
    const material = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'vr-spatial-panel';
    mesh.renderOrder = 10;

    const group = new THREE.Group();
    group.name = 'vr-spatial-menu';
    group.add(mesh);
    group.visible = false;

    let hitRegions = [];
    let hoverId = null;
    let lastLayout = null;

    function drawButton(button) {
        if (!ctx) return;
        const hovered = hoverId === button.id;
        let fill = COLORS.button;
        let color = COLORS.text;
        if (button.disabled) {
            fill = COLORS.buttonDisabled;
            color = COLORS.disabledText;
        } else if (button.active) {
            fill = COLORS.buttonActive;
        } else if (hovered) {
            fill = COLORS.buttonHover;
        }
        roundRect(ctx, button.rect.x, button.rect.y, button.rect.w, button.rect.h, 10);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.fillStyle = color;
        ctx.font = '600 22px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(button.label || button.id, button.rect.x + button.rect.w / 2, button.rect.y + button.rect.h / 2, button.rect.w - 16);
    }

    function draw(layout = {}) {
        lastLayout = layout;
        hitRegions = Array.isArray(layout.hitRegions) ? layout.hitRegions.slice() : [];
        if (!ctx) return hitRegions;

        ctx.clearRect(0, 0, width, height);
        roundRect(ctx, 8, 8, width - 16, height - 16, 22);
        ctx.fillStyle = COLORS.glass;
        ctx.fill();
        ctx.strokeStyle = COLORS.glassEdge;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = COLORS.text;
        ctx.font = '700 30px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(layout.title || 'Otherland', 36, 52);

        for (const tab of layout.tabs || []) {
            const hovered = hoverId === tab.id;
            roundRect(ctx, tab.rect.x, tab.rect.y, tab.rect.w, tab.rect.h, 8);
            ctx.fillStyle = tab.active ? COLORS.tabActive : (hovered ? COLORS.buttonHover : COLORS.tab);
            ctx.fill();
            ctx.fillStyle = COLORS.text;
            ctx.font = '600 18px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(tab.label, tab.rect.x + tab.rect.w / 2, tab.rect.y + tab.rect.h / 2);
        }

        for (const line of layout.lines || []) {
            ctx.fillStyle = line.muted ? COLORS.muted : COLORS.text;
            ctx.font = line.strong ? '600 22px sans-serif' : '20px sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ctx.fillText(line.text, line.x ?? 36, line.y, line.maxWidth || width - 80);
        }

        if (layout.list) {
            const list = layout.list;
            ctx.save();
            ctx.beginPath();
            ctx.rect(list.rect.x, list.rect.y, list.rect.w, list.rect.h);
            ctx.clip();
            for (const item of list.items || []) {
                const y = item.rect.y - (list.scroll || 0);
                if (y + item.rect.h < list.rect.y || y > list.rect.y + list.rect.h) continue;
                const hovered = hoverId === item.id;
                roundRect(ctx, item.rect.x, y, item.rect.w, item.rect.h, 8);
                ctx.fillStyle = item.selected ? COLORS.buttonActive : (hovered ? COLORS.buttonHover : COLORS.button);
                ctx.fill();
                ctx.fillStyle = COLORS.text;
                ctx.font = '20px sans-serif';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillText(item.label, item.rect.x + 14, y + item.rect.h / 2, item.rect.w - 28);
            }
            ctx.restore();

            if (list.contentHeight > list.rect.h) {
                const trackX = list.rect.x + list.rect.w + 8;
                roundRect(ctx, trackX, list.rect.y, 8, list.rect.h, 4);
                ctx.fillStyle = COLORS.scrollTrack;
                ctx.fill();
                const thumbH = Math.max(28, list.rect.h * (list.rect.h / list.contentHeight));
                const maxScroll = Math.max(1, list.contentHeight - list.rect.h);
                const thumbY = list.rect.y + ((list.scroll || 0) / maxScroll) * (list.rect.h - thumbH);
                roundRect(ctx, trackX, thumbY, 8, thumbH, 4);
                ctx.fillStyle = COLORS.scrollThumb;
                ctx.fill();
            }
        }

        for (const button of layout.buttons || []) {
            drawButton(button);
        }

        if (layout.notice) {
            roundRect(ctx, 36, height - 118, width - 72, 86, 12);
            ctx.fillStyle = COLORS.noticeBg;
            ctx.fill();
            ctx.strokeStyle = COLORS.noticeEdge;
            ctx.stroke();
            ctx.fillStyle = COLORS.text;
            ctx.font = '700 20px sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(layout.notice.title || 'Notice', 52, height - 86);
            ctx.fillStyle = COLORS.muted;
            ctx.font = '18px sans-serif';
            ctx.fillText(layout.notice.message || '', 52, height - 56, width - 110);
        }

        if (texture) texture.needsUpdate = true;
        return hitRegions;
    }

    function setHover(id) {
        if (hoverId === id) return;
        hoverId = id;
        if (lastLayout) draw(lastLayout);
    }

    function hitTest(uv) {
        return hitRegionAt(uv, hitRegions, { width, height });
    }

    function setVisible(visible) {
        group.visible = Boolean(visible);
    }

    function dispose() {
        group.parent?.remove(group);
        geometry.dispose();
        material.dispose();
        texture?.dispose();
        hitRegions = [];
        lastLayout = null;
    }

    return {
        canvas,
        texture,
        mesh,
        group,
        width,
        height,
        draw,
        hitTest,
        setHover,
        setVisible,
        dispose,
        getHitRegions() { return hitRegions.slice(); },
        getHoverId() { return hoverId; },
    };
}
