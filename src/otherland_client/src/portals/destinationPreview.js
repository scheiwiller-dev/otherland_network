/** Close-range doorway preview. Same-world portals keep the live camera; cross-node doors use this scene. */
import * as THREE from 'three';
import { previewForNode } from './directory.js';

const cache = new Map();
let directoryPromise = null;

export function createDestinationPreviewScene(preview = {}) {
    const scene = new THREE.Scene();
    const zenith = new THREE.Color(preview.zenith || '#14283a');
    const horizon = new THREE.Color(preview.horizon || '#c5e4f3');
    const ground = new THREE.Color(preview.ground || '#3d5a4c');
    scene.background = horizon.clone();
    const sky = new THREE.Mesh(
        new THREE.SphereGeometry(40, 16, 12),
        new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            uniforms: {
                zenith: { value: zenith },
                horizon: { value: horizon },
                ground: { value: ground },
            },
            vertexShader: `
                varying vec3 vPos;
                void main() {
                    vPos = position;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform vec3 zenith;
                uniform vec3 horizon;
                uniform vec3 ground;
                varying vec3 vPos;
                void main() {
                    float h = normalize(vPos).y;
                    vec3 color = h >= 0.0 ? mix(horizon, zenith, pow(h, 0.65)) : mix(horizon, ground, pow(-h, 0.45));
                    gl_FragColor = vec4(color, 1.0);
                }
            `,
        }),
    );
    scene.add(sky);
    const floor = new THREE.Mesh(
        new THREE.CircleGeometry(12, 24),
        new THREE.MeshStandardMaterial({ color: ground }),
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    scene.add(new THREE.HemisphereLight(horizon, ground, 0.8));
    scene.userData.preview = { ...preview };
    return scene;
}

function principalText(value) {
    if (!value) return '';
    if (typeof value === 'string') return value;
    if (typeof value.toText === 'function') return value.toText();
    return String(value);
}

async function loadDirectory() {
    if (directoryPromise) return directoryPromise;
    directoryPromise = (async () => {
        try {
            const { getAdministratorActor } = await import('../nodes/nodeManager.js');
            const actor = await getAdministratorActor();
            if (!actor?.getAccessibleCanisters) return [];
            const { fetchAllDirectoryPages, isDirectoryPage } = await import('../nodes/directory/directoryPage.js');
            const rows = await fetchAllDirectoryPages((offset, limit) => actor.getAccessibleCanisters(offset, limit));
            const list = isDirectoryPage(rows) ? rows.items : rows;
            return (list || []).map((row) => {
                const id = principalText(Array.isArray(row) ? row[0] : row.canisterId);
                const isPublic = Array.isArray(row) ? Boolean(row[2]) : Boolean(row.isPublic);
                return isPublic ? { id, name: id, source: 'directory' } : null;
            }).filter((entry) => entry?.id);
        } catch {
            return [];
        }
    })();
    return directoryPromise;
}

export async function destinationPreviewFor(nodeId, label = '') {
    const key = String(nodeId || label || 'offline');
    if (cache.has(key)) return cache.get(key);
    const directory = nodeId ? await loadDirectory() : [];
    const preview = previewForNode(nodeId || label || 'offline', directory);
    if (label && (!nodeId || preview.name === nodeId)) preview.name = label;
    cache.set(key, preview);
    return preview;
}

export function resetDestinationPreviewCache() {
    cache.clear();
    directoryPromise = null;
}
