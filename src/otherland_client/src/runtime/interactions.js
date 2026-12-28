/**
 * Live and editor runtime for unified interaction points.
 * Behaviors execute through behaviorRuntime; emit uses the object-to-object
 * event bus, and script stays routed through the Phase C hook.
 */
import * as THREE from 'three';
import { viewerState, sceneObjects } from './sceneContext.js';
import { avatarState } from '../avatars/avatar.js';
import { nodeSettings } from './nodeState.js';
import { createLogger } from '../utils/logger.js';
import {
    cloneInteractionPoint,
    createInteractionPointId,
    interactionActionChangesWorld,
    normalizeInteractionPoint,
    serializeInteractionPointList,
} from '../interactions/definition.js';
import {
    behaviorsFromInteractionPoints,
    mergeInteractionPointsWithBehaviors,
    upsertBehaviorInteractionPoint,
} from '../interactions/migrate.js';
import {
    distance3,
    glowBand,
    glowOpacity,
    nextProximityCrossing,
    worldPositionFromLocalOffset,
} from '../interactions/proximity.js';

const log = createLogger('runtime/interactions');
const worldPositionScratch = new THREE.Vector3();

function showToast(message) {
    import('../ui/actionHints.js').then(({ showActionToast }) => {
        showActionToast(message);
    }).catch(() => {});
}

function findKhetMesh(khetId) {
    return sceneObjects.find((obj) => obj?.userData?.khetId === khetId) || null;
}

function worldPositionOf(object) {
    if (!object) return null;
    if (typeof object.getWorldPosition === 'function') {
        object.updateMatrixWorld?.(true);
        object.getWorldPosition(worldPositionScratch);
        return {
            x: worldPositionScratch.x,
            y: worldPositionScratch.y,
            z: worldPositionScratch.z,
        };
    }
    const position = object.position;
    if (!position) return null;
    return { x: position.x, y: position.y, z: position.z };
}

function playerPosition() {
    return worldPositionOf(avatarState.avatarMesh)
        || worldPositionOf(viewerState.playerRig)
        || worldPositionOf(viewerState.camera)
        || null;
}

function makeGlowTexture() {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return null;
    const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    gradient.addColorStop(0, 'rgba(180, 255, 240, 0.95)');
    gradient.addColorStop(0.35, 'rgba(62, 224, 197, 0.45)');
    gradient.addColorStop(1, 'rgba(62, 224, 197, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
}

class InteractionRuntime {
    constructor() {
        this.points = new Map();
        this.inside = new Map();
        this.glowSprites = new Map();
        this.editorMarkers = new Map();
        this.activeId = null;
        this.selectedId = null;
        this.bound = false;
        this.glowTexture = null;
        this.ownsTriggers = true;
    }

    definitions() {
        return [...this.points.values()].map((item) => cloneInteractionPoint(item));
    }

    listForKhet(khetId) {
        return this.definitions().filter((point) => point.khetId === khetId);
    }

    get(id) {
        return this.points.get(id) ? cloneInteractionPoint(this.points.get(id)) : null;
    }

    replaceAll(list) {
        this.points.clear();
        for (const item of serializeInteractionPointList(list)) {
            this.points.set(item.id, item);
        }
        this.syncBehaviorBridge();
        this.refreshVisuals();
    }

    setPoint(input) {
        const point = normalizeInteractionPoint(input);
        if (!point.khetId) return null;
        this.points.set(point.id, point);
        this.syncBehaviorBridge();
        this.refreshVisuals();
        return cloneInteractionPoint(point);
    }

    removePoint(id) {
        const existed = this.points.delete(id);
        if (this.selectedId === id) this.selectedId = null;
        if (this.activeId === id) this.activeId = null;
        this.inside.delete(id);
        this.syncBehaviorBridge();
        this.refreshVisuals();
        return existed;
    }

    addPoint(khetId, extras = {}) {
        return this.setPoint({
            id: createInteractionPointId(),
            khetId,
            ...extras,
        });
    }

    applyBehaviorBridge(behavior) {
        const next = upsertBehaviorInteractionPoint(this.definitions(), behavior);
        this.replaceAll(next);
        return next;
    }

    syncBehaviorBridge() {
        import('./behaviors.js').then(({ behaviorRuntime }) => {
            behaviorRuntime.replaceAll(behaviorsFromInteractionPoints(this.definitions()));
        }).catch(() => {});
    }

    worldPosition(point) {
        const mesh = findKhetMesh(point?.khetId);
        if (!mesh) return worldPositionFromLocalOffset(null, point?.localOffset);
        mesh.updateMatrixWorld?.(true);
        const local = new THREE.Vector3(...(point.localOffset || [0, 1, 0.45]));
        const world = mesh.localToWorld(local.clone());
        return { x: world.x, y: world.y, z: world.z };
    }

    nearestUsePoint(position = playerPosition()) {
        if (!position) return null;
        let best = null;
        let bestDist = Infinity;
        for (const point of this.points.values()) {
            if (point.trigger !== 'use') continue;
            const world = this.worldPosition(point);
            const dist = distance3(position, world);
            if (dist <= point.range && dist < bestDist) {
                best = point;
                bestDist = dist;
            }
        }
        return best ? { point: cloneInteractionPoint(best), distance: bestDist } : null;
    }

    aimedUsePoint() {
        const camera = viewerState.camera;
        if (!camera) return null;
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
        return this.pointFromRay(raycaster);
    }

    pointFromRay(raycaster) {
        const meshes = sceneObjects.filter((obj) => this.listForKhet(obj?.userData?.khetId).length);
        const hits = raycaster.intersectObjects(meshes, true);
        if (!hits.length) return null;
        let current = hits[0].object;
        while (current) {
            const khetId = current.userData?.khetId;
            if (khetId) {
                const nearby = this.nearestUsePoint();
                const owned = this.listForKhet(khetId).filter((point) => point.trigger === 'use');
                if (owned.length) {
                    const position = playerPosition();
                    let best = null;
                    let bestDist = Infinity;
                    for (const point of owned) {
                        const dist = distance3(position, this.worldPosition(point));
                        if (dist <= point.range && dist < bestDist) {
                            best = point;
                            bestDist = dist;
                        }
                    }
                    if (best) return { point: cloneInteractionPoint(best), distance: bestDist };
                }
                if (nearby?.point?.khetId === khetId) return nearby;
            }
            current = current.parent;
        }
        return null;
    }

    activeUsePoint() {
        return this.aimedUsePoint() || this.nearestUsePoint();
    }

    canTrigger(point) {
        if (!point) return false;
        if (!interactionActionChangesWorld(point.action)) return true;
        return nodeSettings.canInteract !== false;
    }

    async trigger(pointOrId, { source = 'use' } = {}) {
        const point = typeof pointOrId === 'string' ? this.get(pointOrId) : normalizeInteractionPoint(pointOrId);
        if (!point?.id || !this.points.has(point.id)) return false;
        if (!this.canTrigger(point)) {
            showToast('Guests can look around, but cannot use world interactions.');
            return false;
        }
        const action = point.action || {};
        if (action.kind === 'behavior') {
            const { behaviorRuntime } = await import('./behaviors.js');
            behaviorRuntime.setBehavior({
                khetId: point.khetId,
                type: action.behaviorType,
                doorMotion: action.doorMotion,
                autoCloseMs: action.autoCloseMs,
                lightIds: action.lightIds,
                lightGroup: action.lightGroup,
                seatHeight: action.seatHeight,
                seatFacing: action.seatFacing,
                targetPosition: action.targetPosition,
                targetRotation: action.targetRotation,
                title: action.title,
                text: action.text,
                trigger: action.behaviorTrigger,
            });
            const triggered = await behaviorRuntime.trigger(point.khetId, { source });
            if (triggered && point.persistState) {
                const { worldStateRuntime } = await import('../interactions/worldStateRuntime.js');
                await worldStateRuntime.notePersistentChange({
                    khetIds: [point.khetId],
                    persistState: true,
                    emitRuntime: null,
                });
            }
            return triggered;
        }
        if (action.kind === 'emit') {
            const { interactionEmitRuntime } = await import('../interactions/emitRuntime.js');
            const result = await interactionEmitRuntime.executeEmit(action, {
                sourceKhetId: point.khetId,
                fromRemote: false,
                persistState: Boolean(point.persistState),
            });
            return result?.ok !== false;
        }
        if (action.kind === 'script') {
            const { runScriptAction } = await import('../interactions/scriptHook.js');
            const result = await runScriptAction(point, { source });
            if (result?.skipped) {
                log.debug('Interaction script hook is waiting for the Phase C runtime', {
                    id: point.id,
                    handler: action.handler,
                });
            }
            return result?.ok !== false;
        }
        return false;
    }

    triggerActive({ source = 'key' } = {}) {
        const active = this.activeUsePoint();
        if (!active?.point) return false;
        this.trigger(active.point, { source });
        return true;
    }

    triggerFromRay(raycaster) {
        const hit = this.pointFromRay(raycaster);
        if (!hit?.point) return false;
        this.trigger(hit.point, { source: 'vr' });
        return true;
    }

    updateFromViewer() {
        const editor = Boolean(viewerState.sceneEditorActive);
        this.setEditorMarkersVisible(editor);
        this.setGlowVisible(!editor);
        if (editor) {
            this.refreshEditorMarkers();
            return;
        }
        const position = playerPosition();
        if (!position) return;
        const active = this.activeUsePoint();
        this.activeId = active?.point?.id || null;
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 280);
        for (const point of this.points.values()) {
            const world = this.worldPosition(point);
            const dist = distance3(position, world);
            const crossing = nextProximityCrossing(this.inside.get(point.id) === true, dist, point.range);
            this.inside.set(point.id, crossing.inside);
            if (crossing.event && point.trigger === crossing.event) {
                this.trigger(point, { source: crossing.event });
            }
            this.updateGlowSprite(point, dist, pulse);
        }
    }

    ensureGlowTexture() {
        if (!this.glowTexture) this.glowTexture = makeGlowTexture();
        return this.glowTexture;
    }

    updateGlowSprite(point, distance, pulse) {
        const mesh = findKhetMesh(point.khetId);
        if (!mesh || !viewerState.scene) return;
        let sprite = this.glowSprites.get(point.id);
        if (!sprite) {
            const glowMap = this.ensureGlowTexture();
            const material = new THREE.SpriteMaterial({
                ...(glowMap ? { map: glowMap } : {}),
                color: 0x7ff5df,
                transparent: true,
                opacity: 0,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
            });
            sprite = new THREE.Sprite(material);
            sprite.scale.set(0.42, 0.42, 0.42);
            sprite.userData.interactionGlow = true;
            sprite.raycast = () => {};
            mesh.add(sprite);
            this.glowSprites.set(point.id, sprite);
        } else if (sprite.parent !== mesh) {
            sprite.parent?.remove(sprite);
            mesh.add(sprite);
        }
        sprite.position.set(...point.localOffset);
        const band = glowBand(distance, point.range);
        const active = this.activeId === point.id && band === 'in_range';
        const opacity = glowOpacity(distance, point.range, { active });
        sprite.material.opacity = opacity * (band === 'hidden' ? 0 : 0.85 + pulse * 0.15);
        sprite.visible = opacity > 0.01;
        const scale = active ? 0.52 : 0.42;
        sprite.scale.set(scale, scale, scale);
    }

    refreshEditorMarkers() {
        if (!viewerState.sceneEditorActive) {
            this.setEditorMarkersVisible(false);
            return;
        }
        const seen = new Set();
        for (const point of this.points.values()) {
            seen.add(point.id);
            const mesh = findKhetMesh(point.khetId);
            if (!mesh) continue;
            let marker = this.editorMarkers.get(point.id);
            if (!marker) {
                marker = new THREE.Mesh(
                    new THREE.SphereGeometry(0.07, 12, 12),
                    new THREE.MeshBasicMaterial({
                        color: 0x3ee0c5,
                        transparent: true,
                        opacity: 0.9,
                        depthTest: false,
                    }),
                );
                marker.userData.interactionMarker = true;
                marker.userData.interactionPointId = point.id;
                marker.userData.khetId = point.khetId;
                marker.renderOrder = 8;
                this.editorMarkers.set(point.id, marker);
            }
            if (marker.parent !== mesh) {
                marker.parent?.remove(marker);
                mesh.add(marker);
            }
            marker.position.set(...point.localOffset);
            marker.visible = true;
            const selected = this.selectedId === point.id;
            marker.scale.setScalar(selected ? 1.35 : 1);
            marker.material.color.set(selected ? 0xfff1a8 : 0x3ee0c5);
        }
        for (const [id, marker] of this.editorMarkers) {
            if (seen.has(id)) continue;
            marker.parent?.remove(marker);
            this.editorMarkers.delete(id);
        }
    }

    setEditorMarkersVisible(visible) {
        for (const marker of this.editorMarkers.values()) marker.visible = Boolean(visible);
        if (visible) this.refreshEditorMarkers();
    }

    setGlowVisible(visible) {
        if (visible) return;
        for (const sprite of this.glowSprites.values()) {
            sprite.visible = false;
            if (sprite.material) sprite.material.opacity = 0;
        }
    }

    refreshVisuals() {
        if (viewerState.sceneEditorActive) this.refreshEditorMarkers();
        else this.setEditorMarkersVisible(false);
    }

    selectPoint(id) {
        this.selectedId = id || null;
        this.refreshEditorMarkers();
        return this.get(this.selectedId);
    }

    bindInput() {
        if (this.bound || typeof window === 'undefined') return;
        this.bound = true;
        window.addEventListener('keydown', (event) => {
            if (viewerState.sceneEditorActive) return;
            if (typeof event.key !== 'string') return;
            if (event.key.toLowerCase() === 'e') this.triggerActive({ source: 'key' });
        });
        viewerState.canvas?.addEventListener('click', (event) => {
            if (viewerState.sceneEditorActive || event.button !== 0) return;
            const camera = viewerState.camera;
            const canvas = viewerState.canvas;
            if (!camera || !canvas) return;
            const rect = canvas.getBoundingClientRect();
            const pointer = new THREE.Vector2(
                ((event.clientX - rect.left) / rect.width) * 2 - 1,
                -((event.clientY - rect.top) / rect.height) * 2 + 1,
            );
            const raycaster = new THREE.Raycaster();
            raycaster.setFromCamera(pointer, camera);
            this.triggerFromRay(raycaster);
        });
    }
}

export const interactionRuntime = new InteractionRuntime();

export async function syncInteractionsForWorld() {
    const { loadInteractionPointsForNode } = await import('../interactions/persist.js');
    const { loadBehaviorsForNode } = await import('../behaviors/persist.js');
    const { online } = await import('../network/peermesh.js');
    const getActor = async () => {
        const { getUserNodeActor } = await import('../nodes/nodeManager.js');
        return getUserNodeActor();
    };
    const behaviors = await loadBehaviorsForNode({
        nodeType: nodeSettings.nodeType,
        peerBehaviors: online.behaviors || [],
        getActor,
    });
    const loaded = await loadInteractionPointsForNode({
        nodeType: nodeSettings.nodeType,
        peerInteractions: online.interactions || [],
        peerBehaviors: online.behaviors || behaviors,
        getActor,
    });
    const list = mergeInteractionPointsWithBehaviors(loaded, behaviors);
    interactionRuntime.replaceAll(list);
    interactionRuntime.bindInput();
    const { interactionEmitRuntime } = await import('../interactions/emitRuntime.js');
    interactionEmitRuntime.reset();
    if (Array.isArray(online.interactionStates) && online.interactionStates.length) {
        interactionEmitRuntime.applyStates(online.interactionStates);
    }
    const { hydrateWorldStateForWorld } = await import('../interactions/worldStateRuntime.js');
    await hydrateWorldStateForWorld({
        nodeType: nodeSettings.nodeType,
        peerWorldState: online.worldState || [],
        getActor,
    });
    return list;
}

export async function persistInteractions() {
    const { persistInteractionPointsForNode } = await import('../interactions/persist.js');
    return persistInteractionPointsForNode(interactionRuntime.definitions(), {
        nodeType: nodeSettings.nodeType,
        canBuild: nodeSettings.canBuild,
        getActor: async () => {
            const { getUserNodeActor } = await import('../nodes/nodeManager.js');
            return getUserNodeActor();
        },
    });
}

export function hintForActiveInteraction({ canInteract = nodeSettings.canInteract } = {}) {
    const active = interactionRuntime.activeUsePoint();
    if (!active?.point) return null;
    const point = active.point;
    if (canInteract === false && interactionActionChangesWorld(point.action)) {
        return {
            text: 'Guests can look around, but cannot use world interactions.',
            kind: 'interaction-readonly',
            point,
        };
    }
    return {
        text: `[E] ${point.label || 'Interact'}`,
        kind: 'interaction',
        point,
    };
}
