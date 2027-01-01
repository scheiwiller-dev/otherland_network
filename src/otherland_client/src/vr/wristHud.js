/**
 * Compact left-wrist HUD: node name, edit-mode indicator, and menu hint.
 * Visible when the player looks toward the wrist.
 */
import * as THREE from 'three';
import { nodeSettings } from '../runtime/nodeState.js';

const HUD_WIDTH = 256;
const HUD_HEIGHT = 128;

function createCanvas() {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
    const canvas = document.createElement('canvas');
    canvas.width = HUD_WIDTH;
    canvas.height = HUD_HEIGHT;
    return canvas;
}

export function shouldShowWristHud({ headPosition, headForward, wristPosition, lookThreshold = 0.35 } = {}) {
    if (!headPosition || !wristPosition || !headForward) return false;
    const toWrist = new THREE.Vector3(
        wristPosition.x - headPosition.x,
        wristPosition.y - headPosition.y,
        wristPosition.z - headPosition.z,
    );
    if (toWrist.lengthSq() < 1e-6) return false;
    toWrist.normalize();
    const forward = new THREE.Vector3(headForward.x, headForward.y, headForward.z).normalize();
    return forward.dot(toWrist) >= lookThreshold;
}

export function createWristHud({ parent } = {}) {
    const canvas = createCanvas();
    const ctx = canvas ? canvas.getContext('2d') : null;
    const texture = canvas ? new THREE.CanvasTexture(canvas) : null;
    if (texture) {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearFilter;
    }
    const material = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.045), material);
    mesh.name = 'vr-wrist-hud';
    mesh.position.set(0.0, 0.04, 0.06);
    mesh.rotation.x = -Math.PI / 3;
    mesh.visible = false;
    if (parent) parent.add(mesh);

    let lastKey = '';

    function draw({ nodeName = 'TreeHouse', editActive = false } = {}) {
        if (!ctx) return;
        ctx.clearRect(0, 0, HUD_WIDTH, HUD_HEIGHT);
        ctx.fillStyle = 'rgba(8, 12, 20, 0.88)';
        ctx.fillRect(0, 0, HUD_WIDTH, HUD_HEIGHT);
        ctx.strokeStyle = 'rgba(140, 190, 220, 0.55)';
        ctx.strokeRect(2, 2, HUD_WIDTH - 4, HUD_HEIGHT - 4);
        ctx.fillStyle = '#e8eef6';
        ctx.font = '700 22px sans-serif';
        ctx.fillText(String(nodeName).slice(0, 18), 14, 36);
        ctx.fillStyle = editActive ? '#7ddea0' : '#9aabbd';
        ctx.font = '600 18px sans-serif';
        ctx.fillText(editActive ? 'Edit Mode ON' : 'Edit Mode off', 14, 68);
        ctx.fillStyle = '#c5d4e4';
        ctx.font = '16px sans-serif';
        ctx.fillText('Menu: grip side / menu btn', 14, 100);
        if (texture) texture.needsUpdate = true;
    }

    function update({
        headPosition,
        headForward,
        editActive = false,
        nodeName = nodeSettings.nodeId || 'TreeHouse',
    } = {}) {
        const wrist = new THREE.Vector3();
        mesh.getWorldPosition(wrist);
        const visible = shouldShowWristHud({
            headPosition,
            headForward,
            wristPosition: { x: wrist.x, y: wrist.y, z: wrist.z },
        });
        mesh.visible = visible;
        const key = `${nodeName}|${editActive ? 1 : 0}`;
        if (key !== lastKey) {
            draw({ nodeName, editActive });
            lastKey = key;
        }
        return visible;
    }

    function dispose() {
        mesh.parent?.remove(mesh);
        mesh.geometry.dispose();
        material.dispose();
        texture?.dispose();
    }

    draw();

    return { mesh, update, dispose, draw };
}
