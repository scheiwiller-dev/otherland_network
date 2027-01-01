/**
 * PortalPlane meshes, shader window, render target, and destination preview scene.
 * Same-world portals render the live scene; cross-node and mobile doors use a preview scene.
 */
import * as THREE from 'three';
import { createDestinationPreviewScene, destinationPreviewFor } from './destinationPreview.js';
import { PORTAL_RT_SIZE, normalizePortalDefinition } from './definition.js';

const PORTAL_VERT = `
varying vec4 vClipPos;
void main() {
    vClipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = vClipPos;
}
`;

const PORTAL_FRAG = `
uniform sampler2D uPortalMap;
uniform vec2 uResolution;
varying vec4 vClipPos;
void main() {
    vec2 projected = (vClipPos.xy / max(vClipPos.w, 1e-6)) * 0.5 + 0.5;
    vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
    vec2 uv = mix(projected, screenUv, 0.0);
    gl_FragColor = texture2D(uPortalMap, uv);
}
`;

export function makeBadgeTexture(label) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#102028';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#3ee0c5';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
    ctx.fillStyle = '#e8fff8';
    ctx.font = '28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(label || 'Portal').slice(0, 18), canvas.width / 2, canvas.height / 2);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

export function disposeObject(root) {
    if (!root) return;
    root.traverse?.((child) => {
        child.geometry?.dispose?.();
        const material = child.material;
        if (Array.isArray(material)) material.forEach((entry) => entry?.dispose?.());
        else material?.dispose?.();
        material?.map?.dispose?.();
    });
}

export class PortalPlane {
    constructor(definition) {
        this.definition = normalizePortalDefinition(definition);
        this.open = false;
        this.openAmount = 0;
        this.previewActive = false;
        this.renderTarget = null;
        this.previewScene = null;
        this.group = new THREE.Group();
        this.group.name = `portal-${this.definition.id}`;
        this.group.userData.isPortal = true;
        this.group.userData.portalId = this.definition.id;
        this.group.userData.portalMode = this.definition.mode;
        this.windowMesh = null;
        this.doorMesh = null;
        this.frameMesh = null;
        this.badgeMesh = null;
        this.shaderMaterial = null;
        this.spawnedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this.fxMeshes = [];
        this.buildMeshes();
        this.applyPose();
    }

    get id() {
        return this.definition.id;
    }

    matrixWorld() {
        this.group.updateMatrixWorld(true);
        if (this.windowMesh) {
            this.windowMesh.updateMatrixWorld(true);
            return this.windowMesh.matrixWorld;
        }
        return this.group.matrixWorld;
    }

    applyPose() {
        this.group.position.set(...this.definition.position);
        this.group.rotation.set(...this.definition.rotation);
        this.group.updateMatrixWorld(true);
    }

    applyWindowLayout() {
        const offset = this.definition.windowOffset || [0, 0, 0];
        const place = (mesh, z = 0) => {
            if (!mesh) return;
            mesh.position.set(offset[0], offset[1], offset[2] + z);
        };
        place(this.windowMesh, 0);
        place(this.doorMesh, 0.02);
        place(this.frameMesh, -0.04);
        place(this.badgeMesh, 0.04);
        if (this.badgeMesh) this.badgeMesh.position.y = offset[1] + this.definition.height * 0.28;
        for (const mesh of this.fxMeshes) place(mesh, 0.01);
        if (this.frameMesh) this.frameMesh.visible = !this.definition.hostKhetId;
        if (this.windowPreview) {
            place(this.windowPreview, 0.08);
            this.windowPreview.renderOrder = 2;
            this.windowPreview.visible = Boolean(this.group.userData.editorPreview);
        }
    }

    setDefinition(next) {
        const previous = this.definition;
        this.definition = normalizePortalDefinition({ ...this.definition, ...next, id: this.definition.id });
        this.group.userData.portalMode = this.definition.mode;
        const resized = previous.width !== this.definition.width
            || previous.height !== this.definition.height
            || previous.mobile !== this.definition.mobile
            || previous.hostKhetId !== this.definition.hostKhetId;
        if (resized) {
            this.clearMeshes();
            this.buildMeshes();
        }
        this.applyPose();
        this.applyWindowLayout();
        this.syncVisuals();
    }

    clearMeshes() {
        const keep = this.group;
        disposeObject(keep);
        while (keep.children.length) keep.remove(keep.children[0]);
        this.windowMesh = null;
        this.doorMesh = null;
        this.frameMesh = null;
        this.badgeMesh = null;
        this.ringMesh = null;
        this.windowPreview = null;
        this.fxMeshes = [];
        this.shaderMaterial = null;
    }

    buildMeshes() {
        const { width, height, mode } = this.definition;
        this.shaderMaterial = new THREE.ShaderMaterial({
            uniforms: {
                uPortalMap: { value: null },
                uResolution: { value: new THREE.Vector2(PORTAL_RT_SIZE, PORTAL_RT_SIZE) },
            },
            vertexShader: PORTAL_VERT,
            fragmentShader: PORTAL_FRAG,
            side: THREE.DoubleSide,
        });
        this.windowMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), this.shaderMaterial);
        this.windowMesh.userData.isPortalWindow = true;
        this.windowMesh.userData.portalId = this.definition.id;
        this.group.add(this.windowMesh);

        if (this.definition.mobile) {
            this.group.visible = true;
            const ringMat = new THREE.MeshBasicMaterial({
                color: 0x7af0ff,
                transparent: true,
                opacity: 0.95,
            });
            const ring = new THREE.Mesh(
                new THREE.TorusGeometry(Math.min(width, height) * 0.42, 0.045, 10, 28),
                ringMat,
            );
            const ringB = new THREE.Mesh(
                new THREE.TorusGeometry(Math.min(width, height) * 0.5, 0.02, 8, 24),
                ringMat.clone(),
            );
            ringB.rotation.x = Math.PI / 2;
            this.ringMesh = ring;
            this.fxMeshes = [ring, ringB];
            this.group.add(ring, ringB);
            const positions = new Float32Array(36 * 3);
            for (let i = 0; i < 36; i += 1) {
                const angle = (i / 36) * Math.PI * 2;
                positions[i * 3] = Math.cos(angle) * width * 0.46;
                positions[i * 3 + 1] = Math.sin(angle * 2) * height * 0.18;
                positions[i * 3 + 2] = Math.sin(angle) * 0.08;
            }
            const particles = new THREE.Points(
                new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(positions, 3)),
                new THREE.PointsMaterial({ color: 0x7af0ff, size: 0.045, transparent: true, opacity: 0.8 }),
            );
            this.particleMesh = particles;
            this.fxMeshes.push(particles);
            this.group.add(particles);
            this.group.scale.setScalar(0.15);
        }
        this.windowPreview = new THREE.Mesh(
            new THREE.PlaneGeometry(width, height),
            new THREE.MeshBasicMaterial({
                color: 0x3ee0c5,
                transparent: true,
                opacity: 0.72,
                side: THREE.DoubleSide,
                depthWrite: false,
                depthTest: false,
            }),
        );
        this.windowPreview.renderOrder = 8;
        const edges = new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.PlaneGeometry(width, height)),
            new THREE.LineBasicMaterial({ color: 0xe8ffff, depthTest: false }),
        );
        edges.renderOrder = 9;
        this.windowPreview.add(edges);
        this.windowPreview.visible = false;
        this.group.add(this.windowPreview);
        if (mode === 'door') {
            const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a3338, metalness: 0.2, roughness: 0.6 });
            this.frameMesh = new THREE.Mesh(new THREE.BoxGeometry(width + 0.18, height + 0.18, 0.12), frameMat);
            this.frameMesh.position.z = -0.04;
            this.group.add(this.frameMesh);

            this.doorMesh = new THREE.Mesh(
                new THREE.PlaneGeometry(width, height),
                new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.8 }),
            );
            this.doorMesh.position.z = 0.02;
            this.group.add(this.doorMesh);
            if (this.definition.mobile && this.windowMesh) {
                this.windowMesh.material = new THREE.MeshBasicMaterial({
                    color: 0x3ee0c5,
                    transparent: true,
                    opacity: 0.82,
                    side: THREE.DoubleSide,
                });
            }

            const badgeTex = makeBadgeTexture(this.definition.destinationLabel);
            this.badgeMesh = new THREE.Mesh(
                new THREE.PlaneGeometry(width * 0.72, 0.36),
                badgeTex
                    ? new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true })
                    : new THREE.MeshBasicMaterial({ color: 0x3ee0c5 }),
            );
            this.group.add(this.badgeMesh);
        } else {
            this.windowMesh.material = new THREE.MeshBasicMaterial({
                color: 0x66ffe0,
                transparent: true,
                opacity: 0.0,
                side: THREE.DoubleSide,
                depthWrite: false,
            });
        }
        this.applyWindowLayout();
        this.syncVisuals();
    }

    updateMobileFx(now, delta) {
        if (!this.definition.mobile) return;
        const age = Math.max(0, (now - this.spawnedAt) / 1000);
        const burst = Math.min(1, age / 0.35);
        const eased = 1 - (1 - burst) ** 3;
        this.group.scale.setScalar(0.15 + eased * 0.85);
        if (this.ringMesh) this.ringMesh.rotation.z += delta * 1.8;
        if (this.fxMeshes[1]) this.fxMeshes[1].rotation.z -= delta * 1.2;
        if (this.particleMesh) this.particleMesh.rotation.z += delta * 0.8;
        if (this.ringMesh?.material) {
            this.ringMesh.material.opacity = 0.75 + Math.sin(age * 4) * 0.2;
        }
    }

    ensureRenderTarget(renderer) {
        if (this.renderTarget) return this.renderTarget;
        const size = new THREE.Vector2(PORTAL_RT_SIZE, PORTAL_RT_SIZE);
        renderer?.getDrawingBufferSize?.(size);
        const aspect = size.x > 0 && size.y > 0 ? size.x / size.y : 1;
        const width = PORTAL_RT_SIZE;
        const height = Math.max(1, Math.round(PORTAL_RT_SIZE / aspect));
        this.renderTarget = new THREE.WebGLRenderTarget(width, height, {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
        });
        this.shaderMaterial.uniforms.uPortalMap.value = this.renderTarget.texture;
        this.shaderMaterial.uniforms.uResolution.value.set(width, height);
        return this.renderTarget;
    }

    activatePreview() {
        if (this.previewActive) return;
        this.previewActive = true;
        if (this.definition.mode === 'door' && this.definition.targetNodeId && !this.definition.linkedPortalId) {
            const fallback = {
                id: this.definition.targetNodeId,
                name: this.definition.destinationLabel,
                zenith: '#14283a',
                horizon: '#7ec8e3',
                ground: '#3d5a4c',
            };
            this.previewScene = createDestinationPreviewScene(fallback);
            destinationPreviewFor(this.definition.targetNodeId, this.definition.destinationLabel).then((preview) => {
                if (!this.previewActive || !preview) return;
                disposeObject(this.previewScene);
                this.previewScene = createDestinationPreviewScene(preview);
            }).catch(() => {});
        } else if (this.definition.mobile) {
            this.previewScene = createDestinationPreviewScene({
                name: this.definition.destinationLabel,
                zenith: '#2a0a4a',
                horizon: '#7af0ff',
                ground: '#12061f',
            });
        }
        if (this.definition.mode === 'barrier' && this.windowMesh) {
            this.windowMesh.material = this.shaderMaterial;
        }
    }

    deactivatePreview() {
        this.previewActive = false;
        if (this.previewScene) {
            disposeObject(this.previewScene);
            this.previewScene = null;
        }
        if (this.renderTarget) {
            this.renderTarget.dispose();
            this.renderTarget = null;
        }
        if (this.shaderMaterial) {
            this.shaderMaterial.uniforms.uPortalMap.value = null;
        }
        if (this.definition.mode === 'barrier' && this.windowMesh) {
            this.windowMesh.material = new THREE.MeshBasicMaterial({
                color: 0x66ffe0,
                transparent: true,
                opacity: 0.0,
                side: THREE.DoubleSide,
                depthWrite: false,
            });
        }
    }

    syncVisuals() {
        const amount = this.definition.mode === 'barrier' ? (this.open ? 1 : 0) : this.openAmount;
        if (this.windowMesh) {
            this.windowMesh.visible = this.definition.mobile
                ? true
                : (this.definition.mode === 'barrier' ? this.open : amount > 0.05);
        }
        if (this.doorMesh) {
            const mobileOpen = this.definition.mobile;
            this.doorMesh.visible = !mobileOpen && amount < 0.98 && !this.group.userData.editorPreview;
            this.doorMesh.material.transparent = true;
            this.doorMesh.material.opacity = 1 - amount;
            this.doorMesh.scale.set(1 - amount * 0.15, 1 - amount, 1);
        }
        if (this.badgeMesh) {
            this.badgeMesh.visible = !this.definition.mobile && amount < 0.85;
            if (this.badgeMesh.material) {
                this.badgeMesh.material.transparent = true;
                this.badgeMesh.material.opacity = 1 - amount;
            }
        }
        if (this.frameMesh) this.frameMesh.visible = !this.definition.hostKhetId && !this.group.userData.editorPreview;
        if (this.windowPreview) this.windowPreview.visible = Boolean(this.group.userData.editorPreview);
    }

    dispose() {
        this.deactivatePreview();
        disposeObject(this.group);
        this.group.parent?.remove(this.group);
    }
}
