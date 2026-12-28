/**
 * Unified Portal Plane System.
 * Door and barrier modes share PortalPlane: render-target preview, range gating,
 * oblique clipping, and seamless pose teleport.
 */
import * as THREE from 'three';
import { loadTreehousePortals, saveTreehousePortals } from '../storage/treehouseStore.js';
import { keys } from '../input/keys.js';
import { createLogger } from '../utils/logger.js';
import { createDestinationPreviewScene, destinationPreviewFor } from '../portals/destinationPreview.js';
import { isMobileExpired, normalizeDestinationMode } from '../portals/directory.js';
import { normalizePortalWindow } from '../portals/gunPlacement.js';
import {
    applyObliqueNearPlane,
    computeVirtualCameraTransform,
    createCrossingTracker,
    destinationClipPlaneCameraSpace,
    detectPortalCrossing,
    nextPortalOpenState,
    portalMatrixFromPose,
    transformPoseThroughPortal,
} from './portalMath.js';

const log = createLogger('runtime/portals');

export const PORTAL_RT_SIZE = 512;
export const DEFAULT_OPEN_RANGE = 8;
export const DEFAULT_CLOSE_RANGE = 10;
export const DEFAULT_PORTAL_WIDTH = 1.6;
export const DEFAULT_PORTAL_HEIGHT = 2.4;
export const PORTAL_OPEN_SPEED = 3.2;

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

const _playerPos = new THREE.Vector3();
const _prevPos = new THREE.Vector3();
const _portalPos = new THREE.Vector3();
const _virtualCam = new THREE.PerspectiveCamera();
const _clip = new THREE.Vector4();

function uid(prefix = 'portal') {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `${prefix}-${crypto.randomUUID()}`;
    }
    return `${prefix}-${Math.random().toString(16).slice(2)}`;
}

function vec3(value, fallback = [0, 0, 0]) {
    if (Array.isArray(value) && value.length >= 3) {
        return [Number(value[0]) || 0, Number(value[1]) || 0, Number(value[2]) || 0];
    }
    if (value && typeof value === 'object') {
        return [Number(value.x) || 0, Number(value.y) || 0, Number(value.z) || 0];
    }
    return [...fallback];
}

export function normalizePortalDefinition(raw = {}) {
    const mode = raw.mode === 'barrier' ? 'barrier' : 'door';
    const openRange = Number.isFinite(Number(raw.openRange)) ? Number(raw.openRange) : DEFAULT_OPEN_RANGE;
    const closeRange = Number.isFinite(Number(raw.closeRange))
        ? Math.max(Number(raw.closeRange), openRange)
        : Math.max(DEFAULT_CLOSE_RANGE, openRange);
    const width = Number(raw.width) > 0 ? Number(raw.width) : DEFAULT_PORTAL_WIDTH;
    const height = Number(raw.height) > 0 ? Number(raw.height) : DEFAULT_PORTAL_HEIGHT;
    const windowArea = normalizePortalWindow(raw, { windowWidth: width, windowHeight: height });
    return {
        id: raw.id || uid(mode),
        mode,
        position: vec3(raw.position, [0, 1.2, 0]),
        rotation: vec3(raw.rotation, [0, 0, 0]),
        width: windowArea.windowWidth,
        height: windowArea.windowHeight,
        windowWidth: windowArea.windowWidth,
        windowHeight: windowArea.windowHeight,
        windowOffset: windowArea.windowOffset,
        hostKhetId: raw.hostKhetId || null,
        openRange,
        closeRange,
        linkedPortalId: raw.linkedPortalId || null,
        targetNodeId: raw.targetNodeId || null,
        targetPortalId: raw.targetPortalId || null,
        targetPose: raw.targetPose || null,
        destinationLabel: raw.destinationLabel || (mode === 'door' ? 'Destination' : 'Realm'),
        destinationMode: normalizeDestinationMode(raw.destinationMode),
        confirmEntry: raw.confirmEntry !== false,
        mobile: Boolean(raw.mobile),
        expiresAt: Number(raw.expiresAt) || 0,
        durationMs: Number(raw.durationMs) > 0 ? Number(raw.durationMs) : 60000,
    };
}

export function serializePortal(portal) {
    const def = portal?.definition || portal;
    return normalizePortalDefinition(def);
}

function makeBadgeTexture(label) {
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

function createPreviewScene(label) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x14202c);
    scene.add(new THREE.AmbientLight(0xffffff, 0.7));
    const sun = new THREE.DirectionalLight(0xffe6c8, 0.9);
    sun.position.set(2, 4, 3);
    scene.add(sun);
    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 18),
        new THREE.MeshStandardMaterial({ color: 0x3d5a4c }),
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const marker = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 1.2, 1.2),
        new THREE.MeshStandardMaterial({ color: 0x3ee0c5 }),
    );
    marker.position.set(0, 0.6, -3);
    scene.add(marker);
    const badgeTex = makeBadgeTexture(label);
    if (badgeTex) {
        const badge = new THREE.Mesh(
            new THREE.PlaneGeometry(2.4, 1.2),
            new THREE.MeshBasicMaterial({ map: badgeTex }),
        );
        badge.position.set(0, 2.1, -3);
        scene.add(badge);
    }
    scene.userData.previewLabel = label;
    return scene;
}

function disposeObject(root) {
    if (!root) return;
    root.traverse?.((child) => {
        child.geometry?.dispose?.();
        const material = child.material;
        if (Array.isArray(material)) material.forEach((entry) => entry?.dispose?.());
        else material?.dispose?.();
        material?.map?.dispose?.();
    });
}

class PortalPlane {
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

export class PortalManager {
    constructor({
        renderer = null,
        scene = null,
        getCamera = null,
        storage = globalThis.localStorage,
        persist = true,
        onTeleport = null,
        now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
    } = {}) {
        this.renderer = renderer;
        this.scene = scene;
        this.getCamera = getCamera;
        this.storage = storage;
        this.persistEnabled = persist;
        this.onTeleport = onTeleport;
        this.now = now;
        this.portals = new Map();
        this.prevPlayerPos = null;
        this.crossingTracker = createCrossingTracker();
        this.pendingDoor = null;
        this.editorDebug = false;
        this.followHosts = null;
    }

    setEditorPreview(enabled) {
        this.editorDebug = Boolean(enabled);
        for (const portal of this.portals.values()) {
            portal.group.userData.editorPreview = this.editorDebug;
            portal.syncVisuals();
        }
    }

    followHostMeshes(findMesh) {
        if (typeof findMesh !== 'function') return;
        for (const portal of this.portals.values()) {
            const hostId = portal.definition.hostKhetId;
            if (!hostId) continue;
            const mesh = findMesh(hostId);
            if (!mesh) continue;
            portal.group.position.copy(mesh.position);
            portal.group.quaternion.copy(mesh.quaternion);
            portal.definition.position = [mesh.position.x, mesh.position.y, mesh.position.z];
            portal.definition.rotation = [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z];
            portal.group.updateMatrixWorld(true);
        }
    }

    attach({ renderer, scene, getCamera } = {}) {
        if (renderer) this.renderer = renderer;
        if (scene) this.scene = scene;
        if (getCamera) this.getCamera = getCamera;
        for (const portal of this.portals.values()) {
            if (this.scene && portal.group.parent !== this.scene) this.scene.add(portal.group);
        }
    }

    definitions() {
        return [...this.portals.values()].map((portal) => serializePortal(portal));
    }

    persist() {
        if (!this.persistEnabled) return;
        saveTreehousePortals(this.definitions().filter((item) => !item.mobile), this.storage);
    }

    load(definitions = loadTreehousePortals(this.storage)) {
        this.clear({ persist: false });
        for (const raw of definitions || []) this.addPortal(raw, { persist: false });
        return this.definitions();
    }

    addPortal(definition, { persist = true } = {}) {
        const portal = new PortalPlane(definition);
        portal.group.userData.editorPreview = Boolean(this.editorDebug);
        portal.group.visible = true;
        portal.syncVisuals();
        this.portals.set(portal.id, portal);
        if (this.scene) this.scene.add(portal.group);
        if (persist) this.persist();
        return portal;
    }

    addLinkedPair({
        mode = 'door',
        origin = [0, 1.2, 4],
        destination = [8, 1.2, -4],
        destinationRotation = [0, Math.PI, 0],
        destinationLabel = 'Linked realm',
        targetNodeId = null,
    } = {}) {
        const srcId = uid(mode);
        const dstId = uid(mode);
        const src = this.addPortal({
            id: srcId,
            mode,
            position: origin,
            rotation: [0, 0, 0],
            linkedPortalId: dstId,
            destinationLabel,
            targetNodeId,
        }, { persist: false });
        const dst = this.addPortal({
            id: dstId,
            mode,
            position: destination,
            rotation: destinationRotation,
            linkedPortalId: srcId,
            destinationLabel: mode === 'door' ? 'Return' : destinationLabel,
        }, { persist: false });
        this.persist();
        return [src, dst];
    }

    removePortal(id, { persist = true } = {}) {
        const portal = this.portals.get(id);
        if (!portal) return false;
        portal.dispose();
        this.portals.delete(id);
        if (persist) this.persist();
        return true;
    }

    getPortal(id) {
        return this.portals.get(id) || null;
    }

    selectableMeshes() {
        return [...this.portals.values()].map((portal) => portal.group);
    }

    findPortalRoot(object) {
        let current = object;
        while (current) {
            if (current.userData?.isPortal) return current;
            current = current.parent;
        }
        return null;
    }

    updatePortalPose(id, { position, rotation } = {}) {
        const portal = this.portals.get(id);
        if (!portal) return false;
        const next = {};
        if (position) next.position = vec3(position);
        if (rotation) next.rotation = vec3(rotation);
        portal.setDefinition(next);
        this.persist();
        return true;
    }

    clear({ persist = true } = {}) {
        for (const portal of this.portals.values()) portal.dispose();
        this.portals.clear();
        this.prevPlayerPos = null;
        this.crossingTracker.reset();
        if (persist) this.persist();
    }

    linkedPortal(portal) {
        if (portal.definition.linkedPortalId) {
            return this.portals.get(portal.definition.linkedPortalId) || null;
        }
        return null;
    }

    destinationMatrix(portal) {
        const linked = this.linkedPortal(portal);
        if (linked) return linked.matrixWorld();
        if (portal.definition.targetPose) {
            return portalMatrixFromPose(portal.definition.targetPose);
        }
        return portal.matrixWorld();
    }

    playerDistance(portal, playerPos) {
        _portalPos.setFromMatrixPosition(portal.matrixWorld());
        return _playerPos.copy(playerPos).distanceTo(_portalPos);
    }

    update(playerPos, delta = 0.016) {
        if (!playerPos) return [];
        _playerPos.set(playerPos.x || 0, playerPos.y || 0, playerPos.z || 0);
        const events = [];
        const now = this.now();

        for (const portal of this.portals.values()) {
            const distance = this.playerDistance(portal, _playerPos);
            const shouldOpen = nextPortalOpenState({
                currentlyOpen: portal.open,
                distance,
                openRange: portal.definition.openRange,
                closeRange: portal.definition.closeRange,
            });
            if (shouldOpen && !portal.open) {
                portal.open = true;
                portal.activatePreview();
            } else if (!shouldOpen && portal.open) {
                portal.open = false;
                portal.deactivatePreview();
            }

            const targetAmount = portal.open ? 1 : 0;
            if (portal.openAmount < targetAmount) {
                portal.openAmount = Math.min(1, portal.openAmount + PORTAL_OPEN_SPEED * delta);
            } else if (portal.openAmount > targetAmount) {
                portal.openAmount = Math.max(0, portal.openAmount - PORTAL_OPEN_SPEED * delta);
            }
            portal.syncVisuals();
            portal.updateMobileFx(now, delta);
        }
        for (const portal of [...this.portals.values()]) {
            if (isMobileExpired(portal, this.now())) {
                this.removePortal(portal.id);
                events.push({ type: 'expired', portal });
            }
        }

        if (this.prevPlayerPos) {
            _prevPos.copy(this.prevPlayerPos);
            for (const portal of this.portals.values()) {
                if (!portal.open) continue;
                const crossing = detectPortalCrossing(
                    _prevPos,
                    _playerPos,
                    portal.matrixWorld(),
                    portal.definition.width,
                    portal.definition.height,
                );
                if (!this.crossingTracker.consider(portal.id, crossing, now)) continue;
                events.push({ type: 'cross', portal, crossing });
            }
        }

        this.prevPlayerPos = _playerPos.clone();
        return events;
    }

    applyCrossing(portal, pose) {
        const destMatrix = this.destinationMatrix(portal);
        const transformed = transformPoseThroughPortal(
            pose.position,
            pose.quaternion,
            portal.matrixWorld(),
            destMatrix,
            pose.velocity || null,
        );
        const dest = this.linkedPortal(portal);
        if (dest) {
            const local = transformed.position.clone().applyMatrix4(dest.matrixWorld().clone().invert());
            this.crossingTracker.noteArrival(dest.id, Math.sign(local.z) || 1, this.now());
        }
        this.prevPlayerPos = transformed.position.clone();
        if (typeof this.onTeleport === 'function') this.onTeleport(transformed, portal);
        return transformed;
    }

    hidePortalWindows(hidden) {
        const previous = [];
        for (const portal of this.portals.values()) {
            previous.push([portal.windowMesh, portal.windowMesh?.visible]);
            if (portal.windowMesh) portal.windowMesh.visible = hidden ? false : portal.windowMesh.visible;
            if (hidden && portal.doorMesh) portal.doorMesh.visible = false;
        }
        return previous;
    }

    restorePortalWindows(previous) {
        for (const [mesh, visible] of previous) {
            if (mesh) mesh.visible = visible;
        }
        for (const portal of this.portals.values()) portal.syncVisuals();
    }

    renderActivePortals({ renderer = this.renderer, scene = this.scene, camera = this.getCamera?.() } = {}) {
        if (!renderer || !scene || !camera) return 0;
        if (renderer.xr?.isPresenting) return 0;
        if (typeof renderer.render !== 'function' || typeof renderer.setRenderTarget !== 'function') return 0;

        camera.updateMatrixWorld?.(true);
        let rendered = 0;
        const currentTarget = renderer.getRenderTarget?.() || null;

        for (const portal of this.portals.values()) {
            if (!portal.open || !portal.previewActive) continue;
            const target = portal.ensureRenderTarget(renderer);
            const dstMatrix = this.destinationMatrix(portal);
            const virtualMatrix = computeVirtualCameraTransform(
                camera.matrixWorld,
                portal.matrixWorld(),
                dstMatrix,
            );

            _virtualCam.projectionMatrix.copy(camera.projectionMatrix);
            _virtualCam.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
            _virtualCam.matrixWorld.copy(virtualMatrix);
            _virtualCam.matrixWorldInverse.copy(virtualMatrix).invert();
            _virtualCam.matrixWorldAutoUpdate = false;
            _clip.copy(destinationClipPlaneCameraSpace(dstMatrix, virtualMatrix));
            applyObliqueNearPlane(_virtualCam.projectionMatrix, _clip);
            _virtualCam.projectionMatrixInverse.copy(_virtualCam.projectionMatrix).invert();

            const hidden = this.hidePortalWindows(true);
            renderer.setRenderTarget(target);
            renderer.clear?.();
            if (portal.previewScene) {
                renderer.render(portal.previewScene, _virtualCam);
            } else {
                renderer.render(scene, _virtualCam);
            }
            this.restorePortalWindows(hidden);
            rendered += 1;
        }

        renderer.setRenderTarget(currentTarget);
        return rendered;
    }

    async handleDoorEvent(portal, { confirm = true } = {}) {
        if (!portal || portal.definition.mode !== 'door') return false;
        if (confirm && portal.definition.confirmEntry) {
            const { showConfirmDialog } = await import('../ui/dialogs.js');
            const ok = await showConfirmDialog({
                title: 'Enter portal',
                message: `Travel through the portal to ${portal.definition.destinationLabel}?`,
                confirmLabel: 'Enter',
            });
            if (!ok) return false;
        }
        if (portal.definition.targetNodeId && !portal.definition.linkedPortalId) {
            try {
                const { nodeSettings } = await import('./nodeState.js');
                const { enterWorld } = await import('../ui/treehouseControls.js');
                const targetId = portal.definition.targetNodeId;
                portalRuntime.pendingArrival = {
                    targetNodeId: targetId,
                    targetPortalId: portal.definition.targetPortalId || null,
                };
                if (targetId === 'TreeHouse') {
                    await nodeSettings.changeNode({ type: 0, id: 'TreeHouse' });
                } else {
                    await nodeSettings.changeNode({ type: 3, id: targetId });
                }
                const entered = await enterWorld({ lockPointer: false });
                if (!entered) {
                    portalRuntime.pendingArrival = null;
                    return false;
                }
                await portalRuntime.applyPendingArrival();
                return true;
            } catch (error) {
                portalRuntime.pendingArrival = null;
                log.error('Portal node entry failed:', error);
                const { showNoticeDialog } = await import('../ui/dialogs.js');
                await showNoticeDialog({
                    title: 'Portal unavailable',
                    message: 'The destination node could not be entered from this portal.',
                });
                return false;
            }
        }
        return true;
    }

    dispose() {
        this.clear({ persist: false });
    }
}

async function runtimeModules() {
    const [{ viewerState }, { avatarState }, { lookState }, { nodeSettings }] = await Promise.all([
        import('./sceneContext.js'),
        import('../avatars/avatar.js'),
        import('./cameraController.js'),
        import('./nodeState.js'),
    ]);
    return { viewerState, avatarState, lookState, nodeSettings };
}

function readPlayerPoseSync(viewerState, avatarState) {
    const isVR = Boolean(viewerState.renderer?.xr?.isPresenting);
    const body = avatarState.avatarBody;
    let position;
    if (isVR && body) {
        const t = body.translation();
        position = new THREE.Vector3(t.x, t.y, t.z);
    } else if (viewerState.playerRig) {
        position = viewerState.playerRig.position.clone();
    } else if (avatarState.avatarMesh) {
        position = avatarState.avatarMesh.position.clone();
    } else if (viewerState.camera) {
        position = viewerState.camera.position.clone();
    } else {
        position = new THREE.Vector3();
    }
    const quaternion = viewerState.camera
        ? viewerState.camera.quaternion.clone()
        : new THREE.Quaternion();
    let velocity = null;
    if (body?.linvel) {
        const v = body.linvel();
        velocity = new THREE.Vector3(v.x, v.y, v.z);
    }
    return { position, quaternion, velocity };
}

function applyPlayerTeleportSync(transformed, { viewerState, avatarState, lookState }) {
    if (!transformed) return;
    const { position, quaternion, velocity } = transformed;
    const previous = viewerState.playerRig
        ? viewerState.playerRig.position.clone()
        : (viewerState.camera ? viewerState.camera.position.clone() : position.clone());
    const delta = position.clone().sub(previous);

    if (viewerState.camera) {
        viewerState.camera.position.add(delta);
        viewerState.camera.quaternion.copy(quaternion);
        const euler = new THREE.Euler().setFromQuaternion(quaternion, 'YXZ');
        lookState.yaw = euler.y;
        lookState.pitch = euler.x;
    }
    if (viewerState.playerRig) {
        viewerState.playerRig.position.copy(position);
    }
    if (avatarState.avatarMesh && avatarState.avatarMesh.parent !== viewerState.playerRig) {
        avatarState.avatarMesh.position.copy(position);
    }
    if (avatarState.avatarBody) {
        avatarState.avatarBody.setTranslation({ x: position.x, y: position.y, z: position.z }, true);
        if (velocity) {
            avatarState.avatarBody.setLinvel({ x: velocity.x, y: velocity.y, z: velocity.z }, true);
        }
        avatarState.avatarBody.wakeUp?.();
    }
}

export const portalRuntime = {
    manager: null,
    modules: null,
    crossingBusy: false,
    pendingArrival: null,

    async ensureModules() {
        if (!this.modules) this.modules = await runtimeModules();
        return this.modules;
    },

    ensure() {
        if (!this.manager) {
            this.manager = new PortalManager({
                persist: true,
                onTeleport: (transformed) => {
                    if (this.modules) applyPlayerTeleportSync(transformed, this.modules);
                },
            });
        }
        const viewerState = this.modules?.viewerState;
        const nodeSettings = this.modules?.nodeSettings;
        if (nodeSettings) this.manager.persistEnabled = nodeSettings.nodeType === 0;
        if (viewerState) {
            this.manager.attach({
                renderer: viewerState.renderer,
                scene: viewerState.scene,
                getCamera: () => {
                    if (viewerState.renderer?.xr?.isPresenting) {
                        return viewerState.renderer.xr.getCamera(viewerState.camera);
                    }
                    return viewerState.camera;
                },
            });
        }
        return this.manager;
    },

    async syncWorld() {
        const modules = await this.ensureModules();
        const manager = this.ensure();
        const { loadPortalsForNode } = await import('../portals/persist.js');
        const { online } = await import('../network/peermesh.js');
        const list = await loadPortalsForNode({
            nodeType: modules.nodeSettings.nodeType,
            peerPortals: online.portals || [],
            getActor: async () => {
                const { getUserNodeActor } = await import('../nodes/nodeManager.js');
                return getUserNodeActor();
            },
        });
        manager.load(list);
        this.bindLiveInput();
        await this.applyPendingArrival();
        return manager;
    },

    async applyPendingArrival() {
        const pending = this.pendingArrival;
        if (!pending?.targetPortalId) {
            this.pendingArrival = null;
            return false;
        }
        const modules = await this.ensureModules();
        const manager = this.ensure();
        const { resolveExitPortal, exitPortalSpawnPose } = await import('../portals/linking.js');
        const exit = resolveExitPortal(manager.definitions(), pending.targetPortalId);
        this.pendingArrival = null;
        if (!exit) return false;
        const pose = readPlayerPoseSync(modules.viewerState, modules.avatarState);
        const spawn = exitPortalSpawnPose(exit, { playerY: pose.position?.y });
        applyPlayerTeleportSync({
            position: spawn.position,
            quaternion: spawn.quaternion,
            velocity: null,
        }, modules);
        manager.crossingTracker.noteArrival(exit.id, 1, manager.now());
        manager.prevPlayerPos = spawn.position.clone();
        return true;
    },

    bindLiveInput() {
        if (this.inputBound || typeof window === 'undefined') return;
        this.inputBound = true;
        window.addEventListener('keydown', (event) => {
            if (typeof event.key !== 'string' || event.key.toLowerCase() !== 'p' || event.repeat) return;
            if (this.modules?.viewerState?.sceneEditorActive) return;
            const tag = event.target?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            this.togglePortalGun();
        });
        document.getElementById('mobile-portal-btn')?.addEventListener('click', async () => {
            const { unlockPointerForChat } = await import('../ui/gameMenu.js');
            unlockPointerForChat();
            this.togglePortalGun();
        });
        document.getElementById('portal-gun-dial')?.addEventListener('click', () => {
            this.chooseGunDestination();
        });
        document.getElementById('portal-gun-deploy')?.addEventListener('click', () => {
            this.firePortalGun();
        });
        document.getElementById('portal-gun-close')?.addEventListener('click', () => {
            this.closeNearbyMobilePortal();
        });
        document.getElementById('portal-gun-fire')?.addEventListener('click', (event) => {
            event.preventDefault();
            this.firePortalGun();
        });
        const canvas = document.getElementById('canvas');
        canvas?.addEventListener('pointerdown', (event) => {
            if (event.button !== 0 || !this.gunState?.equipped) return;
            if (this.modules?.viewerState?.sceneEditorActive) return;
            if (!document.pointerLockElement && event.pointerType !== 'touch') return;
            this.firePortalGun();
        });
    },

    gun() {
        if (!this.gunState) {
            this.gunState = { equipped: false, destination: null };
        }
        return this.gunState;
    },

    showGunHint(text) {
        import('../ui/actionHints.js').then(({ showActionToast }) => {
            showActionToast(text);
        }).catch(() => {});
    },

    refreshGunHud() {
        const chip = document.getElementById('portal-gun-chip');
        const fire = document.getElementById('portal-gun-fire');
        const state = this.gun();
        if (chip) {
            chip.classList.toggle('hidden', !state.equipped);
            const label = chip.querySelector('[data-gun-dest]');
            if (label) label.textContent = state.destination?.name || 'Select Destination';
        }
        const touch = typeof window !== 'undefined' && 'ontouchstart' in window;
        if (fire) fire.classList.toggle('hidden', !state.equipped || !touch);
        const button = document.getElementById('mobile-portal-btn');
        if (button) button.textContent = state.equipped ? 'Stow' : 'Portal';
    },

    async togglePortalGun() {
        const modules = await this.ensureModules();
        const { canDeployMobilePortal } = await import('../portals/directory.js');
        const { togglePortalGun } = await import('../portals/portalGun.js');
        const { user } = await import('./userState.js');
        if (modules.viewerState?.sceneEditorActive) return this.gun();
        const guest = user.getUserPrincipal?.() === '2vxsx-fae';
        const next = togglePortalGun(this.gun(), {
            canInteract: modules.nodeSettings.canInteract && !guest,
        });
        if (next.blocked) {
            this.showGunHint('Guests cannot deploy a mobile portal.');
            this.gunState = { equipped: false, destination: this.gun().destination };
            this.syncGunVisuals();
            this.refreshGunHud();
            return this.gunState;
        }
        this.gunState = { equipped: next.equipped, destination: this.gun().destination };
        this.syncGunVisuals();
        this.refreshGunHud();
        return this.gunState;
    },

    async chooseGunDestination() {
        const { openPortalDialer } = await import('../portals/dialer.js');
        const { armPortalGun } = await import('../portals/portalGun.js');
        const entry = await openPortalDialer({ title: 'Portal Gun Destination', offerDeploy: true });
        if (!entry) return null;
        this.gunState = armPortalGun(this.gun(), entry);
        this.syncGunVisuals();
        this.refreshGunHud();
        return entry;
    },

    syncGunVisuals() {
        const modules = this.modules;
        const scene = modules?.viewerState?.scene;
        const camera = modules?.viewerState?.camera;
        const avatar = modules?.avatarState?.avatarMesh;
        if (!scene || !camera) return;
        if (!this.gun().equipped) {
            this.hideGunVisuals();
            return;
        }
        if (!this.gunView) {
            if (this.gunLoading) return;
            this.gunLoading = true;
            import('../portals/portalGunVisual.js').then(({ createPortalGunMesh }) => {
                this.gunLoading = false;
                if (!this.gun().equipped) return;
                this.gunView = createPortalGunMesh();
                this.gunHand = createPortalGunMesh();
                this.placeGunVisuals();
            }).catch(() => {});
            return;
        }
        this.placeGunVisuals();
    },

    hideGunVisuals() {
        const roots = [this.gunView, this.gunHand];
        const camera = this.modules?.viewerState?.camera;
        const avatar = this.modules?.avatarState?.avatarMesh;
        for (const parent of [camera, avatar]) {
            parent?.traverse?.((child) => {
                if (child?.userData?.isPortalGun || child?.name === 'portal-gun') roots.push(child);
            });
        }
        for (const root of roots) {
            if (!root) continue;
            root.visible = false;
            root.traverse?.((child) => { child.visible = false; });
            root.parent?.remove(root);
        }
        this.gunView = null;
        this.gunHand = null;
    },

    placeGunVisuals() {
        const camera = this.modules?.viewerState?.camera;
        const avatar = this.modules?.avatarState?.avatarMesh;
        if (!camera || !this.gunView) return;
        const firstPerson = !avatar || camera.position.distanceTo(avatar.getWorldPosition(new THREE.Vector3())) < 1.15;
        if (this.gunView.parent !== camera) camera.add(this.gunView);
        this.gunView.position.set(0.28, -0.22, -0.55);
        this.gunView.rotation.set(0.08, 0.12, 0);
        this.gunView.scale.setScalar(1.35);
        this.gunView.visible = firstPerson || Boolean(this.modules?.viewerState?.renderer?.xr?.isPresenting);
        this.gunView.traverse((child) => { child.visible = this.gunView.visible; });
        if (avatar && this.gunHand) {
            if (this.gunHand.parent !== avatar) avatar.add(this.gunHand);
            this.gunHand.position.set(0.32, 0.95, 0.22);
            this.gunHand.rotation.set(-0.4, 0.2, 0.1);
            this.gunHand.scale.setScalar(1.6);
            this.gunHand.visible = !this.gunView.visible;
            this.gunHand.traverse((child) => { child.visible = this.gunHand.visible; });
        }
    },

    raycastGunShot() {
        const camera = this.modules?.viewerState?.camera;
        const scene = this.modules?.viewerState?.scene;
        if (!camera || !scene) return { hit: null, forward: [0, 0, -1], origin: [0, 1.6, 0] };
        const forward = new THREE.Vector3();
        camera.getWorldDirection(forward);
        const origin = camera.getWorldPosition(new THREE.Vector3());
        const raycaster = new THREE.Raycaster(origin, forward.clone(), 0, 2);
        const targets = [];
        scene.traverse((obj) => {
            if (!obj.isMesh || obj.userData?.isPortalWindow || obj.userData?.portalBeam || obj.userData?.isPortalGun) return;
            if (obj.userData?.isAvatar || obj.parent?.userData?.isAvatar) return;
            let parent = obj.parent;
            while (parent) {
                if (parent.userData?.isPortal || parent.userData?.isPortalGun) return;
                parent = parent.parent;
            }
            targets.push(obj);
        });
        const hits = raycaster.intersectObjects(targets, false);
        const hit = hits.find((item) => item.face && item.distance <= 2) || null;
        return {
            hit: hit ? {
                distance: hit.distance,
                point: [hit.point.x, hit.point.y, hit.point.z],
                normal: hit.face.normal.clone().transformDirection(hit.object.matrixWorld).toArray(),
            } : null,
            forward: [forward.x, forward.y, forward.z],
            origin: [origin.x, origin.y, origin.z],
        };
    },

    groundHeightAt(x, z, fallbackY) {
        const scene = this.modules?.viewerState?.scene;
        if (!scene) return fallbackY;
        const raycaster = new THREE.Raycaster(
            new THREE.Vector3(x, fallbackY + 3, z),
            new THREE.Vector3(0, -1, 0),
            0,
            8,
        );
        const hits = raycaster.intersectObjects(scene.children, true).filter((item) => (
            item.object?.isMesh
            && !item.object.userData?.isPortalWindow
            && !item.object.userData?.isPortalGun
            && !item.object.userData?.isAvatar
        ));
        return hits[0] ? hits[0].point.y : fallbackY;
    },

    showGunBeam(target) {
        const scene = this.modules?.viewerState?.scene;
        const camera = this.modules?.viewerState?.camera;
        if (!scene || !camera) return;
        import('../portals/portalGunVisual.js').then(({ createPortalBeam, disposePortalGunMesh }) => {
            const from = camera.position.clone();
            const beam = createPortalBeam(from, target);
            scene.add(beam);
            window.setTimeout(() => {
                scene.remove(beam);
                disposePortalGunMesh(beam);
            }, 160);
        }).catch(() => {});
    },

    async closeNearbyMobilePortal() {
        const modules = await this.ensureModules();
        const manager = this.ensure();
        const pose = readPlayerPoseSync(modules.viewerState, modules.avatarState);
        let nearest = null;
        let nearestDist = 6;
        for (const portal of manager.portals.values()) {
            if (!portal.definition.mobile) continue;
            const dist = manager.playerDistance(portal, pose.position);
            if (dist < nearestDist) {
                nearest = portal;
                nearestDist = dist;
            }
        }
        if (!nearest) return null;
        const id = nearest.id;
        manager.removePortal(id, { persist: false });
        const { online } = await import('../network/peermesh.js');
        online?.send?.('mobile-portal', { action: 'despawn', portalId: id });
        return id;
    },

    async firePortalGun() {
        const modules = await this.ensureModules();
        const { canDeployMobilePortal, mobileExpiresAt, DEFAULT_MOBILE_MS } = await import('../portals/directory.js');
        const { computeMobilePortalPlacement } = await import('../portals/gunPlacement.js');
        const { user } = await import('./userState.js');
        const guest = user.getUserPrincipal?.() === '2vxsx-fae';
        if (!canDeployMobilePortal({ canInteract: modules.nodeSettings.canInteract && !guest })) {
            this.showGunHint('Guests cannot deploy a mobile portal.');
            return null;
        }
        if (modules.viewerState?.sceneEditorActive) return null;
        if (!this.gun().equipped) await this.togglePortalGun();
        if (!this.gun().destination?.id) {
            await this.chooseGunDestination();
            if (!this.gun().destination?.id) return null;
        }
        const manager = this.ensure();
        if (modules.viewerState?.scene) {
            manager.attach({
                renderer: modules.viewerState.renderer,
                scene: modules.viewerState.scene,
                getCamera: () => modules.viewerState.camera,
            });
        }
        await this.closeNearbyMobilePortal();
        const pose = readPlayerPoseSync(modules.viewerState, modules.avatarState);
        const camera = modules.viewerState.camera;
        const cameraPosition = camera
            ? camera.getWorldPosition(new THREE.Vector3()).toArray()
            : [pose.position.x, pose.position.y + 1, pose.position.z];
        const aim = this.raycastGunShot();
        const floorY = Number.isFinite(pose.position.y) ? pose.position.y : (cameraPosition[1] - 1);
        const provisional = computeMobilePortalPlacement({
            hit: aim.hit,
            cameraPosition,
            forward: aim.forward,
            groundY: floorY,
            height: 2.2,
        });
        const groundY = provisional.mode === 'air'
            ? this.groundHeightAt(provisional.position[0], provisional.position[2], floorY)
            : floorY;
        const placed = computeMobilePortalPlacement({
            hit: aim.hit,
            cameraPosition,
            forward: aim.forward,
            groundY,
            height: 2.2,
        });
        const beamTarget = new THREE.Vector3(...placed.position);
        this.showGunBeam(beamTarget);
        const entry = this.gun().destination;
        const portal = manager.addPortal({
            mode: 'door',
            mobile: true,
            destinationMode: 'dialable',
            position: placed.position,
            rotation: placed.rotation,
            width: 1.2,
            height: 2.2,
            windowWidth: 1.2,
            windowHeight: 2.2,
            targetNodeId: entry.id,
            destinationLabel: entry.name || entry.id,
            expiresAt: mobileExpiresAt(Date.now(), DEFAULT_MOBILE_MS),
            durationMs: DEFAULT_MOBILE_MS,
            confirmEntry: true,
        }, { persist: false });
        portal.group.visible = true;
        portal.group.scale.setScalar(1);
        if (manager.scene && portal.group.parent !== manager.scene) manager.scene.add(portal.group);
        portal.syncVisuals();
        const { online } = await import('../network/peermesh.js');
        online?.send?.('mobile-portal', { action: 'spawn', portal: serializePortal(portal) });
        return portal;
    },

    async commitPortals() {
        const modules = await this.ensureModules();
        const manager = this.ensure();
        const { persistPortalsForNode } = await import('../portals/persist.js');
        await persistPortalsForNode(manager.definitions(), {
            nodeType: modules.nodeSettings.nodeType,
            canBuild: modules.nodeSettings.canBuild,
            getActor: async () => {
                const { getUserNodeActor } = await import('../nodes/nodeManager.js');
                return getUserNodeActor();
            },
        });
        const { online } = await import('../network/peermesh.js');
        online?.send?.('portallist', manager.definitions().filter((item) => !item.mobile));
    },

    async retargetPortal(portalId, entry) {
        const modules = await this.ensureModules();
        const { canRedialPortal } = await import('../portals/directory.js');
        const manager = this.ensure();
        const portal = manager.getPortal(portalId);
        if (!portal || !entry?.id) return false;
        if (!canRedialPortal({
            destinationMode: portal.definition.destinationMode,
            canInteract: modules.nodeSettings.canInteract,
        })) {
            const hint = document.getElementById('interactionHint');
            if (hint) {
                hint.textContent = 'Guests can look through portals, but cannot re-dial them.';
                hint.classList.add('is-visible');
            }
            return false;
        }
        portal.setDefinition({
            targetNodeId: entry.id,
            destinationLabel: entry.name || entry.id,
            linkedPortalId: null,
        });
        await this.commitPortals();
        const { online } = await import('../network/peermesh.js');
        online?.send?.('portal-retarget', {
            portalId,
            targetNodeId: entry.id,
            destinationLabel: entry.name || entry.id,
        });
        return true;
    },

    async openDialer(portalId) {
        const { openPortalDialer } = await import('../portals/dialer.js');
        const entry = await openPortalDialer({ title: 'Portal Dialer' });
        if (!entry) return false;
        return this.retargetPortal(portalId, entry);
    },

    async deployMobilePortal() {
        if (!this.gun().equipped) await this.togglePortalGun();
        if (!this.gun().equipped) return null;
        return this.firePortalGun();
    },

    applyRemotePortals(list = []) {
        const manager = this.ensure();
        const mobile = manager.definitions().filter((item) => item.mobile);
        manager.load([...(Array.isArray(list) ? list : []), ...mobile]);
    },

    applyRemoteRetarget(message = {}) {
        const portal = this.ensure().getPortal(message.portalId);
        if (!portal) return;
        portal.setDefinition({
            targetNodeId: message.targetNodeId,
            destinationLabel: message.destinationLabel || message.targetNodeId,
            linkedPortalId: null,
        });
    },

    applyRemoteMobile(message = {}) {
        const manager = this.ensure();
        if (message.action === 'despawn' && message.portalId) {
            manager.removePortal(message.portalId, { persist: false });
            return;
        }
        if (message.action === 'spawn' && message.portal) {
            manager.addPortal({ ...message.portal, mobile: true }, { persist: false });
        }
    },

    updateFromViewer(delta) {
        if (!this.modules?.viewerState?.scene || !this.modules?.viewerState?.camera) {
            this.ensureModules().then(() => this.ensure());
            return [];
        }
        const manager = this.ensure();
        manager.followHostMeshes((khetId) => {
            const scene = this.modules.viewerState.scene;
            let found = null;
            scene?.traverse?.((obj) => {
                if (!found && obj?.userData?.khetId === khetId) found = obj;
            });
            return found;
        });
        if (this.gun().equipped) this.syncGunVisuals();
        const pose = readPlayerPoseSync(this.modules.viewerState, this.modules.avatarState);
        const events = manager.update(pose.position, delta);
        for (const event of events) {
            if (event.type === 'expired') {
                import('../network/peermesh.js').then(({ online }) => {
                    online?.send?.('mobile-portal', { action: 'despawn', portalId: event.portal.id });
                }).catch(() => {});
            }
        }
        if (!this.crossingBusy) {
            for (const event of events) {
                this.handleCross(event.portal, pose);
            }
            this.maybeInteract(pose);
        }
        return events;
    },

    maybeInteract(pose) {
        if (!keys.has('f') || this.crossingBusy) return;
        const manager = this.ensure();
        let nearest = null;
        let nearestDist = 2.4;
        for (const portal of manager.portals.values()) {
            if (portal.definition.mode !== 'door' || !portal.open) continue;
            const dist = manager.playerDistance(portal, pose.position);
            if (dist < nearestDist) {
                nearest = portal;
                nearestDist = dist;
            }
        }
        if (!nearest) return;
        keys.delete('f');
        if (nearest.definition.destinationMode === 'dialable' && !nearest.definition.linkedPortalId) {
            this.openDialer(nearest.id);
            return;
        }
        this.handleCross(nearest, pose);
    },

    async handleCross(portal, pose) {
        const manager = this.ensure();
        this.crossingBusy = true;
        try {
            if (portal.definition.mode === 'barrier' || portal.definition.linkedPortalId) {
                if (portal.definition.mode === 'door') {
                    const entered = await manager.handleDoorEvent(portal);
                    if (!entered) return;
                }
                manager.applyCrossing(portal, pose);
                return;
            }
            await manager.handleDoorEvent(portal);
        } finally {
            this.crossingBusy = false;
        }
    },

    renderBeforeMainPass() {
        if (!this.manager) return 0;
        const xrPresenting = Boolean(this.modules?.viewerState?.renderer?.xr?.isPresenting);
        if (xrPresenting) return 0;
        return this.manager.renderActivePortals();
    },

    async addDemoPortals() {
        const modules = await this.ensureModules();
        const manager = this.ensure();
        const camera = modules.viewerState.camera;
        const origin = camera
            ? [camera.position.x, 1.2, camera.position.z + 4]
            : [0, 1.2, 4];
        const doors = manager.addLinkedPair({
            mode: 'door',
            origin,
            destination: [origin[0] + 10, 1.2, origin[2] - 8],
            destinationLabel: 'TreeHouse door',
        });
        const barriers = manager.addLinkedPair({
            mode: 'barrier',
            origin: [origin[0] - 4, 1.2, origin[2]],
            destination: [origin[0] - 4, 1.2, origin[2] - 12],
            destinationLabel: 'Inner realm',
        });
        const nodeDoor = manager.addPortal({
            mode: 'door',
            position: [origin[0] + 4, 1.2, origin[2]],
            destinationLabel: 'Demo Node',
            targetNodeId: modules.nodeSettings.userOwnedNodes?.[0]?.canisterId || 'demo-node',
        });
        return { doors, barriers, nodeDoor };
    },
};
