/**
 * Live in-world 3D scene editor: raycast selection, TransformControls gizmo,
 * and collider sync. Persistence stays in TreeHouse local state or the owned node.
 */
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { viewerState, sceneObjects, animationMixers, khetState } from '../runtime/sceneContext.js';
import { worldController } from '../runtime/worldLoader.js';
import { nodeSettings } from '../runtime/nodeState.js';
import { khetController } from '../khet/controller.js';
import { saveToCache } from '../storage/idbCache.js';
import { syncKhetCollider } from '../khet/collider.js';
import {
    degreesToRadians,
    khetMetadataForCanister,
    normalizePosition,
    radiansToDegrees,
    serializeKhetTransform,
    snapValue,
    snapVec3,
    TRANSLATE_SNAP,
    ROTATE_SNAP_DEG,
    SCALE_SNAP,
} from '../khet/pose.js';
import { getUserNodeActor } from '../nodeManager.js';
import { animator } from '../animation.js';
import { createLogger } from '../utils/logger.js';

export {
    degreesToRadians,
    radiansToDegrees,
    snapValue,
    snapVec3,
    serializeKhetTransform,
};

const log = createLogger('editor/sceneEditor');

const editor = {
    active: false,
    snap: false,
    mode: 'translate',
    selectedMesh: null,
    selectedKhetId: null,
    transform: null,
    orbit: null,
    helper: null,
    boxHelper: null,
    raycaster: new THREE.Raycaster(),
    pointer: new THREE.Vector2(),
    pointerDown: null,
    dirty: false,
};

export function isSceneEditorActive() {
    return Boolean(editor.active || viewerState.sceneEditorActive);
}

export function canUseSceneEditor(nodeType = nodeSettings.nodeType) {
    return nodeType === 0 || nodeType === 2;
}

export function refreshWorldEditButton() {
    const mainMenu = document.getElementById('main-menu');
    const inMenu = mainMenu && mainMenu.style.display === 'flex';
    setWorldEditButtonVisible(canUseSceneEditor() && !editor.active && !inMenu);
}

function hud() {
    return document.getElementById('scene-editor-hud');
}

function setHudVisible(visible) {
    const el = hud();
    if (!el) return;
    el.classList.toggle('hidden', !visible);
    el.style.display = visible ? 'block' : 'none';
}

function setWorldEditButtonVisible(visible) {
    const button = document.getElementById('world-edit-in-3d-btn');
    if (!button) return;
    button.classList.toggle('hidden', !visible);
    button.style.display = visible ? 'block' : 'none';
}

function findKhetRoot(object) {
    let current = object;
    while (current) {
        if (current.userData?.khetId) return current;
        current = current.parent;
    }
    return null;
}

function selectableMeshes() {
    const meshes = [];
    for (const loaded of worldController.loadedKhets.values()) {
        if (loaded?.mesh && !loaded.isAvatar) meshes.push(loaded.mesh);
    }
    if (meshes.length) return meshes;
    return sceneObjects.filter((obj) => obj?.userData?.khetId && !obj.userData.isAvatar);
}

function readHudPose() {
    const num = (id, fallback) => {
        const el = document.getElementById(id);
        const value = el ? parseFloat(el.value) : NaN;
        return Number.isFinite(value) ? value : fallback;
    };
    return {
        position: [num('scene-editor-pos-x', 0), num('scene-editor-pos-y', 0), num('scene-editor-pos-z', 0)],
        rotation: degreesToRadians([
            num('scene-editor-rot-x', 0),
            num('scene-editor-rot-y', 0),
            num('scene-editor-rot-z', 0),
        ]),
        scale: [num('scene-editor-scale-x', 1), num('scene-editor-scale-y', 1), num('scene-editor-scale-z', 1)],
    };
}

function writeHudPose(pose) {
    const set = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.value = String(Number(value.toFixed(4)));
    };
    const degrees = radiansToDegrees(pose.rotation);
    set('scene-editor-pos-x', pose.position[0]);
    set('scene-editor-pos-y', pose.position[1]);
    set('scene-editor-pos-z', pose.position[2]);
    set('scene-editor-rot-x', degrees[0]);
    set('scene-editor-rot-y', degrees[1]);
    set('scene-editor-rot-z', degrees[2]);
    set('scene-editor-scale-x', pose.scale[0]);
    set('scene-editor-scale-y', pose.scale[1]);
    set('scene-editor-scale-z', pose.scale[2]);
}

function meshToKhetPose(mesh) {
    const khet = khetController.getKhet(mesh.userData.khetId) || {};
    const loadMesh = mesh.userData.loadMeshPosition || mesh.position;
    const loadKhet = mesh.userData.loadKhetPosition || normalizePosition(khet.position);
    return {
        position: [
            loadKhet[0] + (mesh.position.x - loadMesh.x),
            loadKhet[1] + (mesh.position.y - loadMesh.y),
            loadKhet[2] + (mesh.position.z - loadMesh.z),
        ],
        rotation: [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z],
        scale: [mesh.scale.x, mesh.scale.y, mesh.scale.z],
    };
}

function applyPoseToMesh(mesh, pose) {
    const khet = khetController.getKhet(mesh.userData.khetId) || {};
    const loadMesh = mesh.userData.loadMeshPosition || mesh.position.clone();
    const loadKhet = mesh.userData.loadKhetPosition || normalizePosition(khet.position);
    mesh.position.set(
        loadMesh.x + (pose.position[0] - loadKhet[0]),
        loadMesh.y + (pose.position[1] - loadKhet[1]),
        loadMesh.z + (pose.position[2] - loadKhet[2]),
    );
    mesh.rotation.set(pose.rotation[0], pose.rotation[1], pose.rotation[2]);
    mesh.scale.set(pose.scale[0], pose.scale[1], pose.scale[2]);
    mesh.updateMatrixWorld(true);
}

function refreshHud() {
    const label = document.getElementById('scene-editor-selection');
    if (!editor.selectedMesh || !editor.selectedKhetId) {
        if (label) label.textContent = 'Click a placed object to select it';
        return;
    }
    const khet = khetController.getKhet(editor.selectedKhetId);
    if (label) {
        const type = khet?.khetType || editor.selectedMesh.userData.khetType || 'Object';
        label.textContent = `${type} · ${editor.selectedKhetId}`;
    }
    writeHudPose(meshToKhetPose(editor.selectedMesh));
    updateModeButtons();
}

function updateModeButtons() {
    const modes = {
        translate: 'scene-editor-move',
        rotate: 'scene-editor-rotate',
        scale: 'scene-editor-scale',
    };
    for (const [mode, id] of Object.entries(modes)) {
        const button = document.getElementById(id);
        if (button) button.classList.toggle('is-active', editor.mode === mode);
    }
    const snapBtn = document.getElementById('scene-editor-snap');
    if (snapBtn) snapBtn.classList.toggle('is-active', editor.snap);
}

function applySnap() {
    if (!editor.transform) return;
    if (editor.snap) {
        editor.transform.setTranslationSnap(TRANSLATE_SNAP);
        editor.transform.setRotationSnap(THREE.MathUtils.degToRad(ROTATE_SNAP_DEG));
        editor.transform.setScaleSnap(SCALE_SNAP);
    } else {
        editor.transform.setTranslationSnap(null);
        editor.transform.setRotationSnap(null);
        editor.transform.setScaleSnap(null);
    }
}

function setMode(mode) {
    editor.mode = mode;
    if (editor.transform) editor.transform.setMode(mode);
    updateModeButtons();
}

function toggleSnap() {
    editor.snap = !editor.snap;
    applySnap();
    updateModeButtons();
}

function clearSelection() {
    editor.selectedMesh = null;
    editor.selectedKhetId = null;
    if (editor.transform) editor.transform.detach();
    if (editor.boxHelper) {
        viewerState.scene?.remove(editor.boxHelper);
        editor.boxHelper.geometry?.dispose();
        editor.boxHelper.material?.dispose();
        editor.boxHelper = null;
    }
    refreshHud();
}

function selectMesh(mesh) {
    if (!mesh || mesh.userData?.isAvatar) {
        clearSelection();
        return;
    }
    editor.selectedMesh = mesh;
    editor.selectedKhetId = mesh.userData.khetId;
    if (editor.transform) editor.transform.attach(mesh);
    if (editor.boxHelper) {
        viewerState.scene.remove(editor.boxHelper);
        editor.boxHelper.geometry?.dispose();
        editor.boxHelper.material?.dispose();
    }
    editor.boxHelper = new THREE.BoxHelper(mesh, 0x00d4ff);
    viewerState.scene.add(editor.boxHelper);
    refreshHud();
}

function syncSelectedCollider() {
    if (!editor.selectedMesh || !viewerState.world) return;
    syncKhetCollider(editor.selectedMesh, viewerState.world);
    const loaded = worldController.loadedKhets.get(editor.selectedKhetId);
    if (loaded) loaded.body = editor.selectedMesh.userData.body;
}

function onDraggingChanged(event) {
    if (editor.orbit) editor.orbit.enabled = !event.value;
    if (!event.value) {
        syncSelectedCollider();
        editor.dirty = true;
        refreshHud();
    }
}

function onObjectChange() {
    if (editor.boxHelper) editor.boxHelper.update();
    if (editor.selectedMesh) writeHudPose(meshToKhetPose(editor.selectedMesh));
}

function ensureControls() {
    if (!viewerState.camera || !viewerState.renderer) return;
    if (!editor.transform) {
        editor.transform = new TransformControls(viewerState.camera, viewerState.renderer.domElement);
        editor.helper = editor.transform.getHelper();
        editor.transform.addEventListener('dragging-changed', onDraggingChanged);
        editor.transform.addEventListener('objectChange', onObjectChange);
        applySnap();
        editor.transform.setMode(editor.mode);
    }
    if (editor.helper && editor.helper.parent !== viewerState.scene) {
        viewerState.scene.add(editor.helper);
    }
    if (!editor.orbit) {
        editor.orbit = new OrbitControls(viewerState.camera, viewerState.renderer.domElement);
        editor.orbit.enableDamping = true;
        editor.orbit.dampingFactor = 0.08;
        editor.orbit.screenSpacePanning = true;
    }
    editor.orbit.enabled = true;
}

function teardownControls() {
    clearSelection();
    if (editor.helper && viewerState.scene) viewerState.scene.remove(editor.helper);
    if (editor.transform) {
        editor.transform.removeEventListener('dragging-changed', onDraggingChanged);
        editor.transform.removeEventListener('objectChange', onObjectChange);
        editor.transform.dispose();
        editor.transform = null;
        editor.helper = null;
    }
    if (editor.orbit) {
        editor.orbit.dispose();
        editor.orbit = null;
    }
}

function onPointerDown(event) {
    if (!editor.active || event.button !== 0) return;
    editor.pointerDown = { x: event.clientX, y: event.clientY };
}

function onPointerUp(event) {
    if (!editor.active || event.button !== 0 || !editor.pointerDown) return;
    const dx = event.clientX - editor.pointerDown.x;
    const dy = event.clientY - editor.pointerDown.y;
    editor.pointerDown = null;
    if (Math.hypot(dx, dy) > 4) return;
    if (editor.transform?.dragging) return;
    if (event.target !== viewerState.renderer?.domElement) return;

    const rect = viewerState.renderer.domElement.getBoundingClientRect();
    editor.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    editor.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    editor.raycaster.setFromCamera(editor.pointer, viewerState.camera);
    const hits = editor.raycaster.intersectObjects(selectableMeshes(), true);
    const root = hits.length ? findKhetRoot(hits[0].object) : null;
    if (root) selectMesh(root);
    else clearSelection();
}

function isTypingTarget(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function onKeyDown(event) {
    if (!editor.active || isTypingTarget(event.target)) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        exitSceneEditor();
        return;
    }
    if (key === 'w') setMode('translate');
    if (key === 'e') setMode('rotate');
    if (key === 'r') setMode('scale');
    if (key === 'g') toggleSnap();
}

function onHudInput() {
    if (!editor.selectedMesh) return;
    const pose = readHudPose();
    if (editor.snap) {
        pose.position = snapVec3(pose.position, TRANSLATE_SNAP);
        pose.rotation = degreesToRadians(snapVec3(radiansToDegrees(pose.rotation), ROTATE_SNAP_DEG));
        pose.scale = snapVec3(pose.scale, SCALE_SNAP);
        writeHudPose(pose);
    }
    applyPoseToMesh(editor.selectedMesh, pose);
    syncSelectedCollider();
    editor.dirty = true;
    if (editor.boxHelper) editor.boxHelper.update();
}

async function persistSelected() {
    if (!editor.selectedMesh || !editor.selectedKhetId) return false;
    const khet = khetController.getKhet(editor.selectedKhetId);
    if (!khet) {
        log.error(`Khet ${editor.selectedKhetId} not found`);
        return false;
    }
    const pose = serializeKhetTransform(khet, meshToKhetPose(editor.selectedMesh));

    if (nodeSettings.nodeType === 2) {
        const actor = await getUserNodeActor();
        if (!actor) {
            log.error('Not connected to a node');
            return false;
        }
        const result = await actor.updateKhetMetadata(
            khet.khetId,
            khetMetadataForCanister(khet, pose),
        );
        if (result && typeof result === 'object' && 'err' in result) {
            log.error('updateKhetMetadata failed:', result.err);
            return false;
        }
    }

    khet.position = pose.position;
    khet.rotation = pose.rotation;
    khet.scale = pose.scale;
    khetController.khets[khet.khetId] = khet;

    if (nodeSettings.nodeType === 0) {
        const metadata = { ...khet };
        delete metadata.gltfData;
        nodeSettings.localKhets[khet.khetId] = metadata;
        nodeSettings.saveLocalKhets();
        await saveToCache(khet.khetId, khet);
    }

    editor.selectedMesh.userData.loadMeshPosition = editor.selectedMesh.position.clone();
    editor.selectedMesh.userData.loadKhetPosition = [...pose.position];
    editor.dirty = false;
    const status = document.getElementById('scene-editor-status');
    if (status) status.textContent = 'Saved';
    return true;
}

async function ensureWorldLoaded() {
    if (viewerState.ready) await viewerState.ready;
    if (!viewerState.scene || !viewerState.world) {
        throw new Error('3D viewer is not ready');
    }
    const params = {
        scene: viewerState.scene,
        world: viewerState.world,
        sceneObjects,
        animationMixers,
        khetState,
    };
    await worldController.syncWithNode(params);
    const mainMenu = document.getElementById('main-menu');
    if (mainMenu) mainMenu.style.display = 'none';
    const gameMenu = document.getElementById('game-menu');
    if (gameMenu) gameMenu.style.display = 'none';
    const guiLayer = document.getElementById('guiLayer');
    if (guiLayer) guiLayer.style.display = 'block';
    animator.start();
}

function editorFrame() {
    if (!editor.active) return;
    if (editor.orbit) editor.orbit.update();
    if (editor.boxHelper) editor.boxHelper.update();
}

export async function enterSceneEditor() {
    if (!canUseSceneEditor()) {
        log.warn('3D edit is only available in your TreeHouse or owned node');
        return false;
    }
    if (editor.active) return true;

    viewerState.sceneEditorActive = true;
    editor.active = true;

    try {
        if (viewerState.controls?.isLocked) viewerState.controls.unlock();
        if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
        await ensureWorldLoaded();
        ensureControls();
        viewerState.editorFrameHook = editorFrame;
        setHudVisible(true);
        const friendsHud = document.getElementById('friends-list-hud');
        if (friendsHud) friendsHud.style.display = 'none';
        refreshWorldEditButton();
        refreshHud();
        viewerState.canvas?.focus();
        return true;
    } catch (error) {
        log.error('Failed to enter 3D edit mode:', error);
        exitSceneEditor();
        return false;
    }
}

export function exitSceneEditor() {
    if (!editor.active && !viewerState.sceneEditorActive) return;
    teardownControls();
    editor.active = false;
    editor.dirty = false;
    viewerState.sceneEditorActive = false;
    viewerState.editorFrameHook = null;
    setHudVisible(false);
    const friendsHud = document.getElementById('friends-list-hud');
    if (friendsHud) friendsHud.style.display = '';
    const walkPrompt = document.getElementById('walk-prompt');
    if (walkPrompt) walkPrompt.classList.remove('hidden');
    refreshWorldEditButton();
}

function bindHud() {
    const bindClick = (id, handler) => {
        const el = document.getElementById(id);
        if (el && el.dataset.bound !== '1') {
            el.dataset.bound = '1';
            el.addEventListener('click', handler);
        }
    };
    bindClick('edit-in-3d-btn', () => { enterSceneEditor(); });
    bindClick('world-edit-in-3d-btn', () => { enterSceneEditor(); });
    bindClick('scene-editor-move', () => setMode('translate'));
    bindClick('scene-editor-rotate', () => setMode('rotate'));
    bindClick('scene-editor-scale', () => setMode('scale'));
    bindClick('scene-editor-snap', () => toggleSnap());
    bindClick('scene-editor-save', () => { persistSelected(); });
    bindClick('scene-editor-exit', () => { exitSceneEditor(); });

    for (const id of [
        'scene-editor-pos-x', 'scene-editor-pos-y', 'scene-editor-pos-z',
        'scene-editor-rot-x', 'scene-editor-rot-y', 'scene-editor-rot-z',
        'scene-editor-scale-x', 'scene-editor-scale-y', 'scene-editor-scale-z',
    ]) {
        const el = document.getElementById(id);
        if (el && el.dataset.bound !== '1') {
            el.dataset.bound = '1';
            el.addEventListener('change', onHudInput);
        }
    }
}

export function initSceneEditor() {
    bindHud();
    viewerState.editorFrameHook = null;
    document.addEventListener('keydown', onKeyDown, true);
    const canvas = viewerState.canvas || document.getElementById('canvas');
    if (canvas && canvas.dataset.sceneEditorBound !== '1') {
        canvas.dataset.sceneEditorBound = '1';
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointerup', onPointerUp);
    }
    setHudVisible(false);
    setWorldEditButtonVisible(false);
}
