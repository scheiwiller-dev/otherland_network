/**
 * Live in-world 3D scene editor coordinator: selection, TransformControls, history,
 * and persist. Inspector panels, portal linking, and room spawn live in sibling modules.
 * Persistence stays in TreeHouse local state or the owned node.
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
import { getUserNodeActor } from '../nodes/nodeManager.js';
import { animator } from '../world/animation.js';
import { editorHistory } from './history.js';
import {
    bindOutlinerChrome,
    bindQuickLibraryChrome,
    friendlyKhetLabel,
    getSelectedOutlinerFolderId,
    renderOutliner,
    renderQuickLibrary,
    setOutlinerVisible,
} from './outliner.js';
import {
    assignItemFolder,
    createFolder,
    deleteFolderSafely,
    nestFolder,
    normalizeFolderList,
    renameFolder,
    setFolderCollapsed,
    uniqueFolderName,
} from './outlinerFolders.js';
import {
    applyLoadedSceneState,
    currentOutlinerFolders,
    loadOutlinerStateForNode,
    persistOutlinerWorld,
    setCachedOutlinerFolders,
} from './outlinerPersist.js';
import { displayKhetLabel, normalizeKhetLabel } from '../khet/label.js';
import { applySkyDome, hideEditGrid, setEditGridVisible } from '../runtime/environment.js';
import { bindEnvironmentForm, EDITOR_ENV_IDS, writeEnvironmentForm } from '../ui/environmentControls.js';
import { normalizeColliderMode } from '../khet/pose.js';
import { showConfirmDialog, showPromptDialog } from '../ui/dialogs.js';
import {
    bindBehaviorInspector,
    bindInteractionInspector,
    configureBehaviorInspector,
    writeBehaviorInspector,
    writeInteractionInspector,
} from './interactionInspector.js';
import {
    applyPortalDefinitionsToManager,
    bindPortalInspector,
    configurePortalInspector,
    writePortalInspector,
} from './portalInspector.js';
import {
    addScreenFromDialog,
    applyScreenInspector,
    bindLightInspector,
    bindLightPlacement,
    configureScreenLightInspector,
    persistEditorAtmosphere,
    persistSelectedLightPose,
    persistSelectedScreenPose,
    writeLightInspector,
    writeScreenInspector,
} from './screenLightInspector.js';
import {
    addDemoPortals,
    addDemoReplicant,
    configureRoomActions,
    placeLibraryInFront,
    placeStarterInFront,
    spawnTemplateInEditor,
} from './roomActions.js';
import { portalRuntime } from '../runtime/portals.js';
import {
    hasEditorSelection,
    isEditorTypingTarget,
    shouldHandleEditorDeleteShortcut,
    syncEditorDeleteButtons,
} from './deleteSelection.js';
import {
    findHostedPortal,
    removeHostedPortals,
    removePortalDefinitions,
} from '../portals/linking.js';
import { screenRuntime } from '../runtime/screens.js';
import { replicantRuntime } from '../entities/replicantApi.js';
import { createLogger } from '../utils/logger.js';
import {
    applyMaterialConfig,
    refreshMaterialUv,
} from '../materials/applyMaterial.js';
import {
    cloneMaterialSnapshot,
    defaultMaterialConfig,
    materialSnapshotsEqual,
    treehouseMetadataFromKhet,
} from '../materials/materialConfig.js';
import { assignMaterialToKhet, persistTreehouseMaterial, peerMaterialPayload } from '../materials/persistMaterial.js';
import {
    bindMaterialInspector,
    hideMaterialInspector,
    materialHudStateFromKhet,
    showMaterialInspector,
    writeMaterialHud,
} from './materialInspector.js';
import {
    boundsFromBox3,
    dropOriginFromBounds,
    dropPoseToSurface,
    findSurfaceYBelow,
    resetRotationPose,
    snapPoseToNearestEdge,
} from './alignment.js';
import { peekMaterialClipboard, similarKhetIds } from '../materials/materialClipboard.js';
import {
    bindEditorChrome,
    setEditorLeftTab,
    setEditorModeChrome,
    setEditorRightTab,
    syncEditorViewport,
} from './chrome.js';
import { worldLightRuntime } from '../runtime/worldLights.js';
import { localLock } from './cobuildRuntime.js';
import { formatBatchStats, rebuildWorldBatches, staticBatcher } from '../runtime/instancing.js';
import { loadAtmosphereForNode } from '../runtime/atmospherePersist.js';
import { applyEnvironmentSettings } from '../runtime/environment.js';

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
    selectedPortalId: null,
    selectedScreenId: null,
    selectedLightId: null,
    transform: null,
    orbit: null,
    helper: null,
    boxHelper: null,
    raycaster: new THREE.Raycaster(),
    pointer: new THREE.Vector2(),
    pointerDown: null,
    dirty: false,
    gridVisible: true,
    libraryOpen: true,
    dragBefore: null,
    applyingHistory: false,
};

export function isSceneEditorActive() {
    return Boolean(editor.active || viewerState.sceneEditorActive);
}

export function canUseSceneEditor(nodeType = nodeSettings.nodeType) {
    if (nodeType === 0 || nodeType === 2) return true;
    return nodeType === 3 && Boolean(nodeSettings.canBuild);
}

export function refreshWorldEditButton() {
    setWorldEditButtonVisible(false);
}

function hud() {
    return document.getElementById('scene-editor-hud');
}

function setHudVisible(visible) {
    const el = hud();
    if (!el) return;
    el.classList.toggle('hidden', !visible);
    el.style.display = visible ? 'block' : 'none';
    setEditorModeChrome(visible);
}

export { syncEditorViewport };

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
    if (!meshes.length) {
        meshes.push(...sceneObjects.filter((obj) => obj?.userData?.khetId && !obj.userData.isAvatar));
    }
    const portals = portalRuntime.manager?.selectableMeshes?.() || [];
    const screens = screenRuntime.manager?.selectableMeshes?.() || [];
    const lights = worldLightRuntime.manager?.selectableMeshes?.() || [];
    return meshes.concat(portals, screens, lights, staticBatcher.batches);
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

function portalPose(portal) {
    return {
        position: [...portal.definition.position],
        rotation: [...portal.definition.rotation],
        scale: [1, 1, 1],
    };
}

function screenPose(screen) {
    return {
        position: [
            screen.group.position.x,
            screen.group.position.y,
            screen.group.position.z,
        ],
        rotation: [
            screen.group.rotation.x,
            screen.group.rotation.y,
            screen.group.rotation.z,
        ],
        scale: [
            screen.group.scale.x,
            screen.group.scale.y,
            screen.group.scale.z,
        ],
    };
}

function setObjectPropertiesVisible(visible) {
    const panel = document.getElementById('scene-editor-object-properties');
    if (!panel) return;
    panel.dataset.available = visible ? '1' : '0';
    const propertiesTab = document.querySelector('#scene-editor-right-tabs [data-right-tab="properties"]');
    const tabActive = !propertiesTab || propertiesTab.classList.contains('is-active');
    const show = Boolean(visible) && tabActive;
    panel.classList.toggle('hidden', !show);
    panel.style.display = show ? 'flex' : 'none';
}

function writeObjectInspector(khet) {
    if (!khet) {
        setObjectPropertiesVisible(false);
        return;
    }
    setObjectPropertiesVisible(true);
    const labelInput = document.getElementById('scene-editor-object-label');
    if (labelInput) labelInput.value = displayKhetLabel(khet);
    const folderSelect = document.getElementById('scene-editor-object-folder');
    if (folderSelect) {
        const folders = normalizeFolderList(currentOutlinerFolders());
        folderSelect.replaceChildren();
        const root = document.createElement('option');
        root.value = '';
        root.textContent = 'Ungrouped';
        folderSelect.appendChild(root);
        for (const folder of folders) {
            const option = document.createElement('option');
            option.value = folder.folderId;
            option.textContent = folder.name;
            folderSelect.appendChild(option);
        }
        folderSelect.value = khet.folderId || '';
    }
}

async function persistSceneOrganization() {
    if (nodeSettings.nodeType === 0) {
        for (const khet of Object.values(khetController.khets || {})) {
            if (!khet?.khetId || !nodeSettings.localKhets[khet.khetId]) continue;
            nodeSettings.localKhets[khet.khetId] = {
                ...nodeSettings.localKhets[khet.khetId],
                label: khet.label || '',
                folderId: khet.folderId || '',
                name: khet.name || khet.label || '',
                starterId: khet.starterId || nodeSettings.localKhets[khet.khetId].starterId || '',
            };
        }
        nodeSettings.saveLocalKhets?.();
        for (const khet of Object.values(khetController.khets || {})) {
            if (khet?.khetId && khet.gltfData) await saveToCache(khet.khetId, khet);
        }
    } else {
        for (const khet of Object.values(khetController.khets || {})) {
            if (khet?.khetId && khet.gltfData) await saveToCache(khet.khetId, khet);
        }
    }
    return persistOutlinerWorld(khetController.khets, currentOutlinerFolders(), {
        getActor: async () => getUserNodeActor(),
    });
}

async function applyKhetLabel(khetId, nextLabel) {
    const khet = khetController.getKhet(khetId);
    if (!khet) return;
    const label = normalizeKhetLabel(nextLabel) || displayKhetLabel(khet);
    khet.label = label;
    khet.name = label;
    await persistSceneOrganization();
    refreshHud();
    refreshEditorChrome();
}

async function applyKhetFolder(khetId, folderId) {
    const khet = khetController.getKhet(khetId);
    if (!khet) return;
    assignItemFolder(khet, folderId, currentOutlinerFolders());
    await persistSceneOrganization();
    refreshHud();
    refreshEditorChrome();
}

async function createOutlinerFolder() {
    const parentId = getSelectedOutlinerFolderId();
    const name = await showPromptDialog({
        title: parentId ? 'New subfolder' : 'New folder',
        message: parentId ? 'Name this subfolder.' : 'Name this folder.',
        defaultValue: uniqueFolderName(currentOutlinerFolders(), 'Folder', parentId),
        confirmLabel: 'Create',
    });
    if (name == null) return;
    const created = createFolder(currentOutlinerFolders(), { name, parentId });
    if (!created.ok) return;
    setCachedOutlinerFolders(created.folders);
    await persistSceneOrganization();
    refreshEditorChrome();
}

async function renameSelectedOutlinerFolder() {
    const folderId = getSelectedOutlinerFolderId();
    const folder = currentOutlinerFolders().find((entry) => entry.folderId === folderId);
    if (!folder) return;
    const name = await showPromptDialog({
        title: 'Rename folder',
        message: 'Choose a new folder name.',
        defaultValue: folder.name,
        confirmLabel: 'Rename',
    });
    if (name == null) return;
    await renameOutlinerFolder(folderId, name);
}

async function renameOutlinerFolder(folderId, name) {
    const renamed = renameFolder(currentOutlinerFolders(), folderId, name);
    if (!renamed.ok) return;
    setCachedOutlinerFolders(renamed.folders);
    await persistSceneOrganization();
    refreshEditorChrome();
}

async function deleteSelectedOutlinerFolder() {
    const folderId = getSelectedOutlinerFolderId();
    const folder = currentOutlinerFolders().find((entry) => entry.folderId === folderId);
    if (!folder) return;
    const confirmed = await showConfirmDialog({
        title: 'Delete folder',
        message: `Delete “${folder.name}”? Objects and subfolders inside it will move up. Scene objects stay in the world.`,
        confirmLabel: 'Delete folder',
        danger: true,
    });
    if (!confirmed) return;
    const result = deleteFolderSafely(currentOutlinerFolders(), folderId, khetController.khets);
    if (!result.ok) return;
    setCachedOutlinerFolders(result.folders);
    for (const khet of result.khets) {
        if (khet?.khetId && khetController.khets[khet.khetId]) {
            khetController.khets[khet.khetId].folderId = khet.folderId || '';
        }
    }
    await persistSceneOrganization();
    refreshHud();
    refreshEditorChrome();
}

async function renameSelectedKhetFromOutliner() {
    if (!editor.selectedKhetId) return;
    const khet = khetController.getKhet(editor.selectedKhetId);
    if (!khet) return;
    const name = await showPromptDialog({
        title: 'Rename object',
        message: 'Choose a custom label for this object.',
        defaultValue: displayKhetLabel(khet),
        confirmLabel: 'Rename',
    });
    if (name == null) return;
    await applyKhetLabel(khet.khetId, name);
}


function currentEditorSelection() {
    return {
        selectedKhetId: editor.selectedKhetId,
        selectedPortalId: editor.selectedPortalId,
        selectedScreenId: editor.selectedScreenId,
        selectedLightId: editor.selectedLightId,
    };
}

function refreshDeleteButtons() {
    syncEditorDeleteButtons(document, hasEditorSelection(currentEditorSelection()));
}

function refreshHud() {
    refreshDeleteButtons();
    const label = document.getElementById('scene-editor-selection');
    if (editor.selectedPortalId && editor.selectedMesh) {
        const portal = portalRuntime.manager?.getPortal(editor.selectedPortalId);
        if (label) {
            const mode = portal?.definition.mode || 'door';
            const shortId = String(editor.selectedPortalId || '').replace(/^door-|^barrier-/, '').slice(0, 8);
            label.textContent = `Portal ${mode === 'door' ? 'Door' : mode} · ${shortId}`;
        }
        if (portal) writeHudPose(portalPose(portal));
        writeScreenInspector(null);
        writeObjectInspector(null);
        hideMaterialInspector();
        writeLightInspector(null);
        setEditorRightTab('properties');
        writePortalInspector(portal);
        const screenPanel = document.getElementById('scene-editor-screen');
        if (screenPanel) {
            screenPanel.classList.add('hidden');
            screenPanel.style.display = 'none';
        }
        updateModeButtons();
        return;
    }
    if (editor.selectedScreenId && editor.selectedMesh) {
        const screen = screenRuntime.manager?.getScreen(editor.selectedScreenId);
        if (label) {
            label.textContent = `Screen · ${screen?.definition.title || editor.selectedScreenId}`;
        }
        if (screen) writeHudPose(screenPose(screen));
        writeScreenInspector(screen);
        writeObjectInspector(null);
        hideMaterialInspector();
        writeLightInspector(null);
        updateModeButtons();
        return;
    }
    if (editor.selectedLightId && editor.selectedMesh) {
        const light = worldLightRuntime.manager?.getLight(editor.selectedLightId);
        if (label) label.textContent = `Light · ${light?.meta.fixture || editor.selectedLightId}`;
        if (light) {
            writeHudPose({
                position: light.meta.position,
                rotation: light.meta.rotation,
                scale: [1, 1, 1],
            });
        }
        writeScreenInspector(null);
        writeObjectInspector(null);
        hideMaterialInspector();
        writeLightInspector(light?.meta || null);
        const screenPanel = document.getElementById('scene-editor-screen');
        if (screenPanel) {
            screenPanel.classList.add('hidden');
            screenPanel.style.display = 'none';
        }
        updateModeButtons();
        return;
    }
    if (!editor.selectedMesh || !editor.selectedKhetId) {
        if (label) label.textContent = 'Click a placed object to select it';
        writeScreenInspector(null);
        writeObjectInspector(null);
        hideMaterialInspector();
        writeBehaviorInspector(null);
        writeInteractionInspector(null);
        writePortalInspector(null);
        refreshEditorChrome();
        return;
    }
    writeScreenInspector(null);
    const khet = khetController.getKhet(editor.selectedKhetId);
    writeObjectInspector(khet);
    if (label) {
        const type = khet?.khetType || editor.selectedMesh.userData.khetType || 'Object';
        const friendly = friendlyKhetLabel(khet || { khetId: editor.selectedKhetId, khetType: type });
        const shortId = String(editor.selectedKhetId || '').slice(0, 8);
        label.textContent = `${friendly} · ${shortId}`;
    }
    writeHudPose(meshToKhetPose(editor.selectedMesh));
    writeBehaviorInspector(editor.selectedKhetId);
    writeInteractionInspector(editor.selectedKhetId);
    refreshEditorChrome();
    const hosted = findHostedPortal(portalRuntime.manager?.definitions?.() || [], editor.selectedKhetId);
    if (hosted) {
        writePortalInspector(portalRuntime.manager?.getPortal(hosted.id), { khetId: editor.selectedKhetId });
    } else {
        writePortalInspector(null, { khetId: editor.selectedKhetId });
    }
    const colliderSelect = document.getElementById('scene-editor-collider');
    if (colliderSelect) {
        colliderSelect.value = normalizeColliderMode(khet?.colliderMode || editor.selectedMesh.userData.colliderMode);
    }
    showMaterialInspector(khet);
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
    editor.selectedPortalId = null;
    editor.selectedScreenId = null;
    editor.selectedLightId = null;
    writeLightInspector(null);
    writePortalInspector(null);
    if (editor.transform) editor.transform.detach();
    if (editor.boxHelper) {
        viewerState.scene?.remove(editor.boxHelper);
        editor.boxHelper.geometry?.dispose();
        editor.boxHelper.material?.dispose();
        editor.boxHelper = null;
    }
    refreshHud();
    refreshEditorChrome();
}

function selectLight(group) {
    if (!group?.userData?.lightId) {
        clearSelection();
        return;
    }
    editor.selectedMesh = group;
    editor.selectedKhetId = null;
    editor.selectedPortalId = null;
    editor.selectedScreenId = null;
    editor.selectedLightId = group.userData.lightId;
    if (editor.transform) editor.transform.attach(group);
    if (editor.boxHelper) {
        viewerState.scene.remove(editor.boxHelper);
        editor.boxHelper.geometry?.dispose();
        editor.boxHelper.material?.dispose();
    }
    editor.boxHelper = new THREE.BoxHelper(group, 0xffe08a);
    viewerState.scene.add(editor.boxHelper);
    setEditorRightTab('properties');
    refreshHud();
    refreshEditorChrome();
    const status = document.getElementById('scene-editor-status');
    if (status) status.textContent = '';
}

function selectScreen(group) {
    if (!group?.userData?.screenId) {
        clearSelection();
        return;
    }
    editor.selectedMesh = group;
    editor.selectedKhetId = null;
    editor.selectedPortalId = null;
    editor.selectedScreenId = group.userData.screenId;
    editor.selectedLightId = null;
    if (editor.transform) editor.transform.attach(group);
    if (editor.boxHelper) {
        viewerState.scene.remove(editor.boxHelper);
        editor.boxHelper.geometry?.dispose();
        editor.boxHelper.material?.dispose();
    }
    editor.boxHelper = new THREE.BoxHelper(group, 0xffc857);
    viewerState.scene.add(editor.boxHelper);
    refreshHud();
    refreshEditorChrome();
}

function selectPortal(group) {
    if (!group?.userData?.portalId) {
        clearSelection();
        return;
    }
    editor.selectedMesh = group;
    editor.selectedKhetId = null;
    editor.selectedScreenId = null;
    editor.selectedPortalId = group.userData.portalId;
    editor.selectedLightId = null;
    if (editor.transform) editor.transform.attach(group);
    if (editor.boxHelper) {
        viewerState.scene.remove(editor.boxHelper);
        editor.boxHelper.geometry?.dispose();
        editor.boxHelper.material?.dispose();
    }
    editor.boxHelper = new THREE.BoxHelper(group, 0x3ee0c5);
    viewerState.scene.add(editor.boxHelper);
    refreshHud();
    refreshEditorChrome();
}

function selectMesh(mesh) {
    if (mesh?.userData?.isPortal || mesh?.userData?.portalId) {
        selectPortal(mesh.userData?.isPortal ? mesh : portalRuntime.manager?.findPortalRoot(mesh));
        return;
    }
    if (mesh?.userData?.isScreen || mesh?.userData?.screenId) {
        selectScreen(mesh.userData?.isScreen ? mesh : screenRuntime.manager?.findScreenRoot(mesh));
        return;
    }
    if (!mesh || mesh.userData?.isAvatar) {
        clearSelection();
        return;
    }
    const objectId = mesh.userData.khetId || mesh.userData.portalId || mesh.userData.lightId;
    const owner = localLock(objectId);
    if (owner) {
        const status = document.getElementById('scene-editor-status');
        if (status) status.textContent = `${owner.name} is editing this`;
        return;
    }
    editor.selectedPortalId = null;
    editor.selectedScreenId = null;
    editor.selectedLightId = null;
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
    refreshEditorChrome();
}

function posesEqual(a, b) {
    if (!a || !b) return false;
    return ['position', 'rotation', 'scale'].every((key) =>
        a[key].every((value, index) => Math.abs(value - b[key][index]) < 1e-6));
}

function clonePose(pose) {
    return {
        position: [...pose.position],
        rotation: [...pose.rotation],
        scale: [...pose.scale],
    };
}

function findMeshByKhetId(khetId) {
    const loaded = worldController.loadedKhets.get(khetId);
    if (loaded?.mesh) return loaded.mesh;
    return sceneObjects.find((obj) => obj?.userData?.khetId === khetId) || null;
}

function applyPoseToKhet(khetId, pose) {
    const mesh = findMeshByKhetId(khetId);
    const khet = khetController.getKhet(khetId);
    if (!mesh || !khet || !pose) return;
    applyPoseToMesh(mesh, pose);
    khet.position = [...pose.position];
    khet.rotation = [...pose.rotation];
    khet.scale = [...pose.scale];
    if (viewerState.world) {
        syncKhetCollider(mesh, viewerState.world);
        const loaded = worldController.loadedKhets.get(khetId);
        if (loaded) loaded.body = mesh.userData.body;
    }
    refreshMaterialUv(mesh, khet);
    if (editor.selectedKhetId === khetId) {
        editor.selectedMesh = mesh;
        if (editor.transform) editor.transform.attach(mesh);
        if (editor.boxHelper) editor.boxHelper.update();
        writeHudPose(pose);
    }
}

function recordTransform(khetId, before, after) {
    if (editor.applyingHistory || !khetId || !before || !after || posesEqual(before, after)) return;
    editorHistory.push({
        type: 'transform',
        khetId,
        before: clonePose(before),
        after: clonePose(after),
    });
    updateHistoryButtons();
}

function updateHistoryButtons() {
    const undoBtn = document.getElementById('scene-editor-undo');
    const redoBtn = document.getElementById('scene-editor-redo');
    if (undoBtn) undoBtn.disabled = !editorHistory.canUndo();
    if (redoBtn) redoBtn.disabled = !editorHistory.canRedo();
}

async function applyMaterialCommand(khetId, snapshot) {
    const mesh = findMeshByKhetId(khetId);
    const khet = khetController.getKhet(khetId);
    if (!mesh || !khet || !snapshot) return;
    assignMaterialToKhet(khet, snapshot.config, snapshot.albedo);
    await applyMaterialConfig(mesh, snapshot.config || defaultMaterialConfig(), {
        albedoBytes: snapshot.albedo,
        originalSize: khet.originalSize,
        scale: [mesh.scale.x, mesh.scale.y, mesh.scale.z],
    });
    if (editor.selectedKhetId === khetId) writeMaterialHud(snapshot.config, snapshot.albedo);
    await persistMaterialEdit(khet);
}

async function applyHistoryCommand(command, direction) {
    if (!command) return;
    if (command.type === 'group') {
        const steps = direction === 'undo' ? [...command.commands].reverse() : command.commands;
        for (const step of steps) await applyHistoryCommand(step, direction);
        return;
    }
    if (command.type === 'transform') {
        applyPoseToKhet(command.khetId, direction === 'undo' ? command.before : command.after);
        return;
    }
    if (command.type === 'material') {
        await applyMaterialCommand(command.khetId, direction === 'undo' ? command.before : command.after);
        return;
    }
    if (command.type === 'spawn') {
        const { removeSpawnedKhets, restoreSpawnedKhets } = await import('../library/starter/spawnRoom.js');
        if (direction === 'undo') {
            await removeSpawnedKhets(command.khetIds || []);
            for (const khetId of command.khetIds || []) {
                worldController.unloadKhet(khetId, viewerState.scene, viewerState.world);
            }
            for (const light of command.lights || []) {
                worldLightRuntime.manager?.removeLight(light.lightId);
            }
            if (command.lights?.length) await worldLightRuntime.persist();
        } else {
            await restoreSpawnedKhets(command.snapshots || []);
            for (const light of command.lights || []) {
                worldLightRuntime.manager?.addLight(light);
            }
            if (command.lights?.length) await worldLightRuntime.persist();
        }
        await refreshLoadedWorld();
        return;
    }
    const side = direction === 'undo' ? 'before' : 'after';
    if (command.type === 'screen-transform' || command.type === 'screen-props') {
        const pose = command[side];
        screenRuntime.manager?.updateScreen(command.screenId, pose);
        const screen = screenRuntime.manager?.getScreen(command.screenId);
        if (screen) selectScreen(screen.group);
        await screenRuntime.persist();
        return;
    }
    if (command.type === 'screen-add') {
        if (direction === 'undo') {
            screenRuntime.manager?.removeScreen(command.screen.id);
            clearSelection();
        } else {
            const screen = screenRuntime.manager?.addScreen(command.screen);
            if (screen) selectScreen(screen.group);
        }
        await screenRuntime.persist();
        refreshEditorChrome();
        return;
    }
    if (command.type === 'portal') {
        const next = direction === 'undo' ? command.before : command.after;
        const portal = portalRuntime.manager?.getPortal(command.portalId);
        portal?.setDefinition(next);
        writePortalInspector(portal);
        await portalRuntime.commitPortals();
        return;
    }
    if (command.type === 'behavior') {
        const next = direction === 'undo' ? command.before : command.after;
        const { behaviorRuntime, persistBehaviors } = await import('../runtime/behaviors.js');
        behaviorRuntime.setBehavior(next);
        writeBehaviorInspector(command.khetId);
        writeInteractionInspector(command.khetId);
        await persistBehaviors();
        const { persistInteractions } = await import('../runtime/interactions.js');
        await persistInteractions();
        return;
    }
    if (command.type === 'atmosphere') {
        const env = direction === 'undo' ? command.before : command.after;
        await persistEditorAtmosphere(env);
        writeEnvironmentForm(EDITOR_ENV_IDS, env);
        return;
    }
    if (command.type === 'light-add') {
        if (direction === 'undo') {
            worldLightRuntime.manager?.removeLight(command.light.lightId);
            clearSelection();
        } else {
            const light = worldLightRuntime.manager?.addLight(command.light);
            if (light?.group) selectLight(light.group);
        }
        await worldLightRuntime.persist();
        refreshEditorChrome();
        return;
    }
    if (command.type === 'light-update' || command.type === 'light-transform') {
        const light = worldLightRuntime.manager?.updateLight(command.lightId, direction === 'undo' ? command.before : command.after);
        if (light?.group) selectLight(light.group);
        await worldLightRuntime.persist();
        return;
    }
    if (command.type === 'light-delete') {
        if (direction === 'undo') {
            const light = worldLightRuntime.manager?.addLight(command.light);
            if (light?.group) selectLight(light.group);
        } else {
            worldLightRuntime.manager?.removeLight(command.light.lightId);
            clearSelection();
        }
        await worldLightRuntime.persist();
        refreshEditorChrome();
        return;
    }
    if (command.type === 'screen-delete') {
        if (direction === 'undo') {
            const screen = screenRuntime.manager?.addScreen(command.screen);
            if (screen) selectScreen(screen.group);
        } else {
            screenRuntime.manager?.removeScreen(command.screen.id);
            clearSelection();
        }
        await screenRuntime.persist();
        refreshEditorChrome();
    }
}

async function undoEdit() {
    const command = editorHistory.undo();
    if (!command) {
        updateHistoryButtons();
        return;
    }
    editor.applyingHistory = true;
    await applyHistoryCommand(command, 'undo');
    editor.applyingHistory = false;
    updateHistoryButtons();
}

async function redoEdit() {
    const command = editorHistory.redo();
    if (!command) {
        updateHistoryButtons();
        return;
    }
    editor.applyingHistory = true;
    await applyHistoryCommand(command, 'redo');
    editor.applyingHistory = false;
    updateHistoryButtons();
}

function refreshEditorChrome() {
    renderOutliner({
        selectedKhetId: editor.selectedKhetId,
        selectedPortalId: editor.selectedPortalId,
        selectedScreenId: editor.selectedScreenId,
        portals: portalRuntime.manager?.definitions?.() || [],
        screens: screenRuntime.manager?.definitions?.() || [],
        lights: worldLightRuntime.definitions(),
        selectedLightId: editor.selectedLightId,
        replicants: replicantRuntime.registry.list(),
        onSelect: (khetId) => {
            const mesh = findMeshByKhetId(khetId);
            if (mesh) selectMesh(mesh);
        },
        onSelectPortal: (portalId) => {
            const portal = portalRuntime.manager?.getPortal(portalId);
            if (portal) selectPortal(portal.group);
        },
        onSelectScreen: (screenId) => {
            const screen = screenRuntime.manager?.getScreen(screenId);
            if (screen) selectScreen(screen.group);
        },
        onSelectLight: (lightId) => {
            const light = worldLightRuntime.manager?.getLight(lightId);
            if (light) selectLight(light.group);
        },
        folders: currentOutlinerFolders(),
        onRenameKhet: (khetId, next) => { applyKhetLabel(khetId, next); },
        onRenameFolder: (folderId, next) => { renameOutlinerFolder(folderId, next); },
        onMoveKhet: (khetId, folderId) => { applyKhetFolder(khetId, folderId); },
        onNestFolder: async (folderId, parentId) => {
            const nested = nestFolder(currentOutlinerFolders(), folderId, parentId);
            if (!nested.ok) return;
            setCachedOutlinerFolders(nested.folders);
            await persistSceneOrganization();
            refreshEditorChrome();
        },
        onToggleFolder: async (folderId, collapsed) => {
            const next = setFolderCollapsed(currentOutlinerFolders(), folderId, collapsed);
            if (!next.ok) return;
            setCachedOutlinerFolders(next.folders);
            await persistSceneOrganization();
        },
    });
    updateHistoryButtons();
    const gridBtn = document.getElementById('scene-editor-grid');
    if (gridBtn) gridBtn.classList.toggle('is-active', editor.gridVisible);
}

function syncSelectedCollider() {
    if (!editor.selectedMesh || !viewerState.world) return;
    syncKhetCollider(editor.selectedMesh, viewerState.world);
    const loaded = worldController.loadedKhets.get(editor.selectedKhetId);
    if (loaded) loaded.body = editor.selectedMesh.userData.body;
}


function onTransformMouseDown() {
    if (editor.selectedScreenId && editor.selectedMesh) {
        editor.dragBefore = screenRuntime.snapshot(editor.selectedScreenId);
        return;
    }
    if (editor.selectedPortalId && editor.selectedMesh) {
        editor.dragBefore = {
            position: [
                editor.selectedMesh.position.x,
                editor.selectedMesh.position.y,
                editor.selectedMesh.position.z,
            ],
            rotation: [
                editor.selectedMesh.rotation.x,
                editor.selectedMesh.rotation.y,
                editor.selectedMesh.rotation.z,
            ],
            scale: [1, 1, 1],
        };
        return;
    }
    if (editor.selectedLightId) {
        editor.dragBefore = worldLightRuntime.snapshot(editor.selectedLightId);
        return;
    }
    if (editor.selectedMesh) editor.dragBefore = clonePose(meshToKhetPose(editor.selectedMesh));
}

function persistSelectedPortalPose() {
    if (!editor.selectedPortalId || !editor.selectedMesh) return;
    portalRuntime.manager?.updatePortalPose(editor.selectedPortalId, {
        position: [
            editor.selectedMesh.position.x,
            editor.selectedMesh.position.y,
            editor.selectedMesh.position.z,
        ],
        rotation: [
            editor.selectedMesh.rotation.x,
            editor.selectedMesh.rotation.y,
            editor.selectedMesh.rotation.z,
        ],
    });
}

function onDraggingChanged(event) {
    if (editor.orbit) editor.orbit.enabled = !event.value;
    if (!event.value) {
        if (editor.selectedPortalId) {
            persistSelectedPortalPose();
            editor.dirty = true;
            editor.dragBefore = null;
            refreshHud();
            return;
        }
        if (editor.selectedLightId) {
            persistSelectedLightPose();
            editor.dirty = true;
            editor.dragBefore = null;
            refreshHud();
            return;
        }
        if (editor.selectedScreenId) {
            persistSelectedScreenPose();
            const after = screenRuntime.snapshot(editor.selectedScreenId);
            if (editor.dragBefore && after) {
                editorHistory.push({
                    type: 'screen-transform',
                    screenId: editor.selectedScreenId,
                    before: editor.dragBefore,
                    after,
                });
            }
            screenRuntime.persist();
            editor.dirty = true;
            editor.dragBefore = null;
            refreshHud();
            return;
        }
        syncSelectedCollider();
        refreshMaterialUv(editor.selectedMesh, khetController.getKhet(editor.selectedKhetId));
        editor.dirty = true;
        if (editor.selectedMesh && editor.dragBefore) {
            recordTransform(editor.selectedKhetId, editor.dragBefore, meshToKhetPose(editor.selectedMesh));
        }
        editor.dragBefore = null;
        refreshHud();
    }
}

function onObjectChange() {
    if (editor.boxHelper) editor.boxHelper.update();
    if (editor.selectedPortalId && editor.selectedMesh) {
        writeHudPose({
            position: [
                editor.selectedMesh.position.x,
                editor.selectedMesh.position.y,
                editor.selectedMesh.position.z,
            ],
            rotation: [
                editor.selectedMesh.rotation.x,
                editor.selectedMesh.rotation.y,
                editor.selectedMesh.rotation.z,
            ],
            scale: [1, 1, 1],
        });
        return;
    }
    if (editor.selectedScreenId && editor.selectedMesh) {
        writeHudPose(screenPose({ group: editor.selectedMesh }));
        return;
    }
    if (editor.selectedLightId && editor.selectedMesh) {
        writeHudPose({
            position: [
                editor.selectedMesh.position.x,
                editor.selectedMesh.position.y,
                editor.selectedMesh.position.z,
            ],
            rotation: [
                editor.selectedMesh.rotation.x,
                editor.selectedMesh.rotation.y,
                editor.selectedMesh.rotation.z,
            ],
            scale: [1, 1, 1],
        });
        return;
    }
    if (editor.selectedMesh) {
        writeHudPose(meshToKhetPose(editor.selectedMesh));
        refreshMaterialUv(editor.selectedMesh, khetController.getKhet(editor.selectedKhetId));
    }
}

function ensureControls() {
    if (!viewerState.camera || !viewerState.renderer) return;
    if (!editor.transform) {
        editor.transform = new TransformControls(viewerState.camera, viewerState.renderer.domElement);
        editor.helper = editor.transform.getHelper();
        editor.transform.addEventListener('dragging-changed', onDraggingChanged);
        editor.transform.addEventListener('objectChange', onObjectChange);
        editor.transform.addEventListener('mouseDown', onTransformMouseDown);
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
        editor.transform.removeEventListener('mouseDown', onTransformMouseDown);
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
    const instancedHit = hits.find((hit) => hit.object?.isInstancedMesh);
    if (instancedHit) {
        const khetId = staticBatcher.resolve(instancedHit.object, instancedHit.instanceId);
        const mesh = khetId ? staticBatcher.promote(khetId) : null;
        const root = mesh ? (findKhetRoot(mesh) || mesh) : null;
        if (root) {
            selectMesh(root);
            return;
        }
    }
    const portalRoot = hits.length ? portalRuntime.manager?.findPortalRoot(hits[0].object) : null;
    if (portalRoot) {
        selectPortal(portalRoot);
        return;
    }
    const screenRoot = hits.length ? screenRuntime.manager?.findScreenRoot(hits[0].object) : null;
    if (screenRoot) {
        selectScreen(screenRoot);
        return;
    }
    const lightRoot = hits.length ? worldLightRuntime.manager?.findLightRoot(hits[0].object) : null;
    if (lightRoot) {
        selectLight(lightRoot);
        return;
    }
    const markerHit = hits.find((hit) => hit.object?.userData?.interactionMarker);
    if (markerHit) {
        const khetId = markerHit.object.userData.khetId;
        const mesh = khetId ? findMeshByKhetId(khetId) : findKhetRoot(markerHit.object);
        if (mesh) selectMesh(mesh);
        import('../runtime/interactions.js').then(({ interactionRuntime }) => {
            interactionRuntime.selectPoint(markerHit.object.userData.interactionPointId);
            writeInteractionInspector(khetId, markerHit.object.userData.interactionPointId);
            setEditorRightTab('properties');
        }).catch(() => {});
        return;
    }
    const root = hits.length ? findKhetRoot(hits[0].object) : null;
    if (root) selectMesh(root);
    else clearSelection();
}

function onKeyDown(event) {
    if (!editor.active || isEditorTypingTarget(event.target)) return;
    if (typeof event.key !== 'string') return;
    if (shouldHandleEditorDeleteShortcut(event, { editorActive: editor.active })) {
        event.preventDefault();
        deleteSelected();
        return;
    }
    const key = event.key.toLowerCase();
    if (key === 'escape') {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        leaveEditMode();
        return;
    }
    const modifier = event.ctrlKey || event.metaKey;
    if (modifier && key === 'z' && event.shiftKey) {
        event.preventDefault();
        redoEdit();
        return;
    }
    if (modifier && key === 'z') {
        event.preventDefault();
        undoEdit();
        return;
    }
    if (modifier && key === 'y') {
        event.preventDefault();
        redoEdit();
        return;
    }
    if (key === 'w') setMode('translate');
    if (key === 'e') setMode('rotate');
    if (key === 'r') setMode('scale');
    if (key === 'g' && !event.shiftKey) toggleSnap();
    if (key === 'f') {
        event.preventDefault();
        dropSelectedToFloor();
    }
}

function applyColliderMode() {
    if (!editor.selectedMesh || !editor.selectedKhetId) return;
    const mode = normalizeColliderMode(document.getElementById('scene-editor-collider')?.value);
    const khet = khetController.getKhet(editor.selectedKhetId);
    editor.selectedMesh.userData.colliderMode = mode;
    if (khet) khet.colliderMode = mode;
    syncSelectedCollider();
    if (nodeSettings.nodeType === 0 && khet) {
        nodeSettings.localKhets[khet.khetId] = treehouseMetadataFromKhet(khet);
        nodeSettings.saveLocalKhets();
    }
}

function currentMaterialState() {
    if (!editor.selectedKhetId) return null;
    const khet = khetController.getKhet(editor.selectedKhetId);
    if (!khet) return null;
    return materialHudStateFromKhet(khet);
}

async function previewSelectedMaterial(config, albedo) {
    if (!editor.selectedMesh || !editor.selectedKhetId) return;
    const khet = khetController.getKhet(editor.selectedKhetId);
    await applyMaterialConfig(editor.selectedMesh, config, {
        albedoBytes: albedo,
        originalSize: khet?.originalSize,
        scale: [editor.selectedMesh.scale.x, editor.selectedMesh.scale.y, editor.selectedMesh.scale.z],
    });
}

async function persistMaterialEdit(khet) {
    if (!khet) return;
    khetController.khets[khet.khetId] = khet;
    if (nodeSettings.nodeType === 0) {
        await persistTreehouseMaterial(khet, { nodeSettings, saveToCache });
    } else if (nodeSettings.nodeType === 2) {
        try {
            const actor = await getUserNodeActor();
            if (actor) {
                await actor.updateKhetMetadata(khet.khetId, khetMetadataForCanister(khet));
            }
        } catch (error) {
            log.error('Failed to persist material metadata:', error);
        }
    }
    try {
        const { online } = await import('../network/peermesh.js');
        if (online.isHosting) online.send('khet-material', peerMaterialPayload(khet));
    } catch (error) {
        log.debug('Peer material broadcast skipped:', error);
    }
}

async function commitSelectedMaterial(config, albedo, before) {
    if (editor.applyingHistory || !editor.selectedKhetId || !editor.selectedMesh) return;
    const khet = khetController.getKhet(editor.selectedKhetId);
    if (!khet) return;
    const next = cloneMaterialSnapshot(config, albedo);
    const previous = before
        ? cloneMaterialSnapshot(before.config, before.albedo)
        : (() => {
            const state = materialHudStateFromKhet(khet);
            return cloneMaterialSnapshot(state.config, state.albedo);
        })();
    if (materialSnapshotsEqual(previous, next)) return;
    assignMaterialToKhet(khet, next.config, next.albedo);
    editorHistory.push({
        type: 'material',
        khetId: khet.khetId,
        before: previous,
        after: next,
    });
    updateHistoryButtons();
    editor.dirty = true;
    await persistMaterialEdit(khet);
}

function onHudInput() {
    if (editor.selectedScreenId && editor.selectedMesh) {
        const before = screenRuntime.snapshot(editor.selectedScreenId);
        const pose = readHudPose();
        editor.selectedMesh.position.set(...pose.position);
        editor.selectedMesh.rotation.set(...pose.rotation);
        editor.selectedMesh.scale.set(...pose.scale);
        persistSelectedScreenPose();
        const after = screenRuntime.snapshot(editor.selectedScreenId);
        if (before && after) {
            editorHistory.push({
                type: 'screen-transform',
                screenId: editor.selectedScreenId,
                before,
                after,
            });
        }
        screenRuntime.persist();
        editor.dirty = true;
        if (editor.boxHelper) editor.boxHelper.update();
        return;
    }
    if (editor.selectedPortalId && editor.selectedMesh) {
        const pose = readHudPose();
        editor.selectedMesh.position.set(...pose.position);
        editor.selectedMesh.rotation.set(...pose.rotation);
        persistSelectedPortalPose();
        editor.dirty = true;
        if (editor.boxHelper) editor.boxHelper.update();
        return;
    }
    if (editor.selectedLightId && editor.selectedMesh) {
        const pose = readHudPose();
        editor.selectedMesh.position.set(...pose.position);
        editor.selectedMesh.rotation.set(...pose.rotation);
        persistSelectedLightPose();
        editor.dirty = true;
        if (editor.boxHelper) editor.boxHelper.update();
        return;
    }
    if (!editor.selectedMesh) return;
    const before = clonePose(meshToKhetPose(editor.selectedMesh));
    const pose = readHudPose();
    if (editor.snap) {
        pose.position = snapVec3(pose.position, TRANSLATE_SNAP);
        pose.rotation = degreesToRadians(snapVec3(radiansToDegrees(pose.rotation), ROTATE_SNAP_DEG));
        pose.scale = snapVec3(pose.scale, SCALE_SNAP);
        writeHudPose(pose);
    }
    applyPoseToMesh(editor.selectedMesh, pose);
    syncSelectedCollider();
    refreshMaterialUv(editor.selectedMesh, khetController.getKhet(editor.selectedKhetId));
    editor.dirty = true;
    recordTransform(editor.selectedKhetId, before, meshToKhetPose(editor.selectedMesh));
    if (editor.boxHelper) editor.boxHelper.update();
}

function selectedWorldBounds() {
    if (!editor.selectedMesh) return null;
    editor.selectedMesh.updateMatrixWorld(true);
    return boundsFromBox3(new THREE.Box3().setFromObject(editor.selectedMesh));
}

function otherEditableMeshes() {
    return getEditableKhetMeshes().filter((mesh) => mesh !== editor.selectedMesh);
}

function otherWorldBounds() {
    return otherEditableMeshes().map((mesh) => {
        mesh.updateMatrixWorld(true);
        return boundsFromBox3(new THREE.Box3().setFromObject(mesh));
    });
}

async function commitAlignedPose(nextPose, statusText) {
    if (!editor.selectedMesh || !editor.selectedKhetId || !nextPose) return false;
    const before = clonePose(meshToKhetPose(editor.selectedMesh));
    applyPoseToKhet(editor.selectedKhetId, nextPose);
    recordTransform(editor.selectedKhetId, before, meshToKhetPose(editor.selectedMesh));
    editor.dirty = true;
    await persistSelected();
    const status = document.getElementById('scene-editor-status');
    if (status && statusText) status.textContent = statusText;
    return true;
}

async function dropSelectedToFloor() {
    if (!editor.selectedMesh || editor.selectedPortalId || editor.selectedScreenId) return false;
    const bounds = selectedWorldBounds();
    if (!bounds) return false;
    const surfaceY = findSurfaceYBelow({
        origin: dropOriginFromBounds(bounds),
        meshes: otherEditableMeshes(),
        ignoreRoot: editor.selectedMesh,
        fallbackY: 0,
        raycaster: editor.raycaster,
    });
    const pose = dropPoseToSurface(meshToKhetPose(editor.selectedMesh), bounds, surfaceY);
    return commitAlignedPose(pose, 'Dropped to floor');
}

async function snapSelectedToEdge() {
    if (!editor.selectedMesh || editor.selectedPortalId || editor.selectedScreenId) return false;
    const bounds = selectedWorldBounds();
    const result = snapPoseToNearestEdge(meshToKhetPose(editor.selectedMesh), bounds, otherWorldBounds());
    if (!result.snapped) {
        const status = document.getElementById('scene-editor-status');
        if (status) status.textContent = 'No nearby edge to snap to';
        return false;
    }
    return commitAlignedPose(result.pose, 'Snapped to nearest edge');
}

async function resetSelectedRotation() {
    if (!editor.selectedMesh || editor.selectedPortalId || editor.selectedScreenId) return false;
    const pose = resetRotationPose(meshToKhetPose(editor.selectedMesh));
    return commitAlignedPose(pose, 'Reset rotation');
}

async function applyCopiedMaterialToSimilar() {
    const copied = peekMaterialClipboard();
    const source = editor.selectedKhetId ? khetController.getKhet(editor.selectedKhetId) : null;
    if (!copied || !source) return;
    const ids = similarKhetIds(khetController.khets, source);
    if (!ids.length) {
        const status = document.getElementById('scene-editor-status');
        if (status) status.textContent = 'No similar objects to paint';
        return;
    }
    const commands = [];
    for (const khetId of ids) {
        const khet = khetController.getKhet(khetId);
        if (!khet) continue;
        const beforeState = materialHudStateFromKhet(khet);
        const before = cloneMaterialSnapshot(beforeState.config, beforeState.albedo);
        const after = cloneMaterialSnapshot(copied.config, copied.albedo);
        if (materialSnapshotsEqual(before, after)) continue;
        await applyMaterialCommand(khetId, after);
        commands.push({ type: 'material', khetId, before, after });
    }
    if (commands.length) {
        editorHistory.push({ type: 'group', label: 'Apply material to similar', commands });
        updateHistoryButtons();
        editor.dirty = true;
    }
    const status = document.getElementById('scene-editor-status');
    if (status) status.textContent = `Applied material to ${commands.length} similar object${commands.length === 1 ? '' : 's'}`;
}

async function persistSelected() {
    if (editor.selectedScreenId) {
        persistSelectedScreenPose();
        await applyScreenInspector();
        const status = document.getElementById('scene-editor-status');
        if (status && !status.textContent) status.textContent = 'Saved';
        editor.dirty = false;
        return true;
    }
    if (editor.selectedPortalId) {
        persistSelectedPortalPose();
        portalRuntime.manager?.persist();
        const status = document.getElementById('scene-editor-status');
        if (status) status.textContent = 'Saved';
        editor.dirty = false;
        return true;
    }
    if (editor.selectedLightId) {
        persistSelectedLightPose();
        const status = document.getElementById('scene-editor-status');
        if (status) status.textContent = 'Saved';
        editor.dirty = false;
        return true;
    }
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
    khet.colliderMode = normalizeColliderMode(
        document.getElementById('scene-editor-collider')?.value || khet.colliderMode,
    );
    const labelInput = document.getElementById('scene-editor-object-label');
    if (labelInput && labelInput.value) {
        khet.label = normalizeKhetLabel(labelInput.value) || khet.label;
        khet.name = khet.label;
    }
    const folderSelect = document.getElementById('scene-editor-object-folder');
    if (folderSelect) assignItemFolder(khet, folderSelect.value, currentOutlinerFolders());
    khetController.khets[khet.khetId] = khet;

    if (nodeSettings.nodeType === 0) {
        nodeSettings.localKhets[khet.khetId] = treehouseMetadataFromKhet(khet);
        nodeSettings.saveLocalKhets();
        await saveToCache(khet.khetId, khet);
    }
    await persistSceneOrganization();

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
    await portalRuntime.syncWorld();
    await screenRuntime.syncWorld();
    await worldLightRuntime.syncWorld();
    const { syncBehaviorsForWorld } = await import('../runtime/behaviors.js');
    await syncBehaviorsForWorld();
    const { syncInteractionsForWorld } = await import('../runtime/interactions.js');
    await syncInteractionsForWorld();
    const atmosphere = await loadAtmosphereForNode({
        nodeType: nodeSettings.nodeType,
        getActor: async () => {
            const { getUserNodeActor } = await import('../nodes/nodeManager.js');
            return getUserNodeActor();
        },
    });
    applyEnvironmentSettings(atmosphere);
    applySkyDome(viewerState.scene);
    const hasSceneObject = Object.values(khetController.khets).some((khet) => khet.khetType === 'SceneObject');
    if (!hasSceneObject && nodeSettings.groundPlane && !worldController.fallbackGround) {
        await worldController.loadFallbackGround(nodeSettings);
    }
    const mainMenu = document.getElementById('main-menu');
    if (mainMenu) mainMenu.style.display = 'none';
    const gameMenu = document.getElementById('game-menu');
    if (gameMenu) gameMenu.style.display = 'none';
    const guiLayer = document.getElementById('guiLayer');
    if (guiLayer) guiLayer.style.display = 'none';
    animator.start();
}

function editorFrame() {
    if (!editor.active) return;
    if (editor.orbit) editor.orbit.update();
    if (editor.boxHelper) editor.boxHelper.update();
    editor.presenceTick = (editor.presenceTick || 0) + 1;
    if (editor.presenceTick % 90 === 0) {
        import('./cobuildRuntime.js').then(({ pulsePresence }) => pulsePresence()).catch(() => {});
    }
    const stats = document.getElementById('scene-editor-stats');
    if (stats) stats.textContent = formatBatchStats();
    import('../runtime/interactions.js').then(({ interactionRuntime }) => {
        interactionRuntime.refreshEditorMarkers();
    }).catch(() => {});
}

function worldParams() {
    return {
        scene: viewerState.scene,
        world: viewerState.world,
        sceneObjects,
        animationMixers,
        khetState,
    };
}

async function refreshLoadedWorld() {
    await worldController.syncWithNode(worldParams());
    const hasSceneObject = Object.values(khetController.khets).some((khet) => khet.khetType === 'SceneObject');
    if (hasSceneObject) {
        worldController.unloadFallbackGround(viewerState.scene, viewerState.world);
    } else if (nodeSettings.groundPlane && !worldController.fallbackGround) {
        await worldController.loadFallbackGround(nodeSettings);
    }
    rebuildWorldBatches(
        [...worldController.loadedKhets.values()].filter((item) => item?.mesh && !item.isAvatar).map((item) => item.mesh),
        viewerState.scene,
    );
    refreshEditorChrome();
}


function toggleGrid() {
    editor.gridVisible = !editor.gridVisible;
    setEditGridVisible(editor.active && editor.gridVisible);
    refreshEditorChrome();
}

async function duplicateSelected() {
    if (!editor.selectedKhetId) return;
    const source = khetController.getKhet(editor.selectedKhetId);
    if (!source) return;
    if (!source.gltfData) {
        await khetController.fetchGltfDataForKhet(source.khetId);
    }
    if (!source.gltfData) {
        log.error(`Cannot duplicate ${source.khetId}: missing asset bytes`);
        return;
    }
    const pose = editor.selectedMesh ? meshToKhetPose(editor.selectedMesh) : serializeKhetTransform(source);
    const copy = {
        ...source,
        khetId: crypto.randomUUID(),
        gltfData: source.gltfData,
        hash: source.hash,
        position: [pose.position[0] + 1, pose.position[1], pose.position[2]],
        rotation: [...pose.rotation],
        scale: [...pose.scale],
    };

    if (nodeSettings.nodeType === 0) {
        const { saveToCache } = await import('../storage/idbCache.js');
        const { saveTreehouseKhet } = await import('../khet/placeLocal.js');
        await saveTreehouseKhet(copy, { saveToCache, nodeSettings, khetController });
    } else if (nodeSettings.nodeType === 2) {
        const { uploadKhet } = await import('../khet/upload.js');
        await uploadKhet(copy);
        khetController.khets[copy.khetId] = copy;
    }
    await persistSceneOrganization();

    await refreshLoadedWorld();
    const mesh = findMeshByKhetId(copy.khetId);
    if (mesh) selectMesh(mesh);
}








async function deleteSelected() {
    if (!hasEditorSelection(currentEditorSelection())) return;
    if (editor.selectedScreenId) {
        const confirmed = await showConfirmDialog({
            title: 'Delete screen',
            message: 'Delete this screen from the world?',
            confirmLabel: 'Delete',
            danger: true,
        });
        if (!confirmed) return;
        const snapshot = screenRuntime.snapshot(editor.selectedScreenId);
        const screenId = editor.selectedScreenId;
        clearSelection();
        screenRuntime.manager?.removeScreen(screenId);
        if (snapshot) editorHistory.push({ type: 'screen-delete', screen: snapshot });
        await screenRuntime.persist();
        refreshEditorChrome();
        refreshDeleteButtons();
        return;
    }
    if (editor.selectedLightId) {
        const confirmed = await showConfirmDialog({
            title: 'Delete light',
            message: 'Delete this light from the world?',
            confirmLabel: 'Delete',
            danger: true,
        });
        if (!confirmed) return;
        const snapshot = worldLightRuntime.snapshot(editor.selectedLightId);
        const lightId = editor.selectedLightId;
        clearSelection();
        worldLightRuntime.manager?.removeLight(lightId);
        if (snapshot) editorHistory.push({ type: 'light-delete', light: snapshot });
        await worldLightRuntime.persist();
        refreshEditorChrome();
        refreshDeleteButtons();
        return;
    }
    if (editor.selectedKhetId) {
        const khetId = editor.selectedKhetId;
        const confirmed = await showConfirmDialog({
            title: 'Delete object',
            message: 'Delete this placed object from the world?',
            confirmLabel: 'Delete',
            danger: true,
        });
        if (!confirmed) return;
        const manager = portalRuntime.manager;
        const hosted = removeHostedPortals(manager?.definitions?.() || [], khetId);
        if (manager) applyPortalDefinitionsToManager(manager, hosted);
        clearSelection();
        await khetController.removeEntry(khetId);
        worldController.unloadKhet(khetId, viewerState.scene, viewerState.world);
        await persistSceneOrganization();
        await portalRuntime.commitPortals();
        await refreshLoadedWorld();
        refreshDeleteButtons();
        return;
    }
    if (editor.selectedPortalId) {
        const confirmed = await showConfirmDialog({
            title: 'Delete portal',
            message: 'Delete this portal plane from the world?',
            confirmLabel: 'Delete',
            danger: true,
        });
        if (!confirmed) return;
        const portalId = editor.selectedPortalId;
        const manager = portalRuntime.manager;
        clearSelection();
        applyPortalDefinitionsToManager(manager, removePortalDefinitions(manager?.definitions?.() || [], portalId));
        await portalRuntime.commitPortals();
        refreshEditorChrome();
        refreshDeleteButtons();
    }
}


function toggleLibraryDrawer() {
    editor.libraryOpen = !editor.libraryOpen;
    setEditorLeftTab(editor.libraryOpen ? 'library' : 'outliner');
    const toggle = document.getElementById('scene-quick-library-toggle');
    if (toggle) toggle.textContent = editor.libraryOpen ? 'Hide' : 'Show';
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
        const loaded = await loadOutlinerStateForNode({
            peerFolders: (await import('../network/peermesh.js')).online.outlinerFolders || [],
            peerSceneMeta: (await import('../network/peermesh.js')).online.khetSceneMeta || [],
            getActor: async () => getUserNodeActor(),
        });
        applyLoadedSceneState(khetController.khets, loaded);
        ensureControls();
        viewerState.editorFrameHook = editorFrame;
        portalRuntime.ensure().setEditorPreview(true);
        setHudVisible(true);
        setOutlinerVisible(true);
        editor.libraryOpen = false;
        setEditorLeftTab('outliner');
        setEditorRightTab('transform');
        const friendsHud = document.getElementById('friends-list-hud');
        if (friendsHud) friendsHud.style.display = 'none';
        const infoBox = document.getElementById('info-box');
        if (infoBox) infoBox.style.display = 'none';
        setEditGridVisible(editor.gridVisible);
        refreshWorldEditButton();
        refreshHud();
        refreshEditorChrome();
        writeEnvironmentForm(EDITOR_ENV_IDS);
        bindQuickLibraryChrome({
            onPlace: placeLibraryInFront,
            onPlaceStarter: placeStarterInFront,
            onSpawnTemplate: spawnTemplateInEditor,
        });
        await renderQuickLibrary({
            onPlace: placeLibraryInFront,
            onPlaceStarter: placeStarterInFront,
            onSpawnTemplate: spawnTemplateInEditor,
        });
        viewerState.canvas?.focus();
        return true;
    } catch (error) {
        log.error('Failed to enter 3D edit mode:', error);
        exitSceneEditor();
        return false;
    }
}

export function undoSceneEdit() {
    undoEdit();
}

export function redoSceneEdit() {
    redoEdit();
}

export function canUndoSceneEdit() {
    return editorHistory.canUndo();
}

export function canRedoSceneEdit() {
    return editorHistory.canRedo();
}

export function getSelectedKhetId() {
    return editor.selectedKhetId;
}

export function selectKhetById(khetId) {
    const mesh = findMeshByKhetId(khetId);
    if (!mesh) return false;
    selectMesh(mesh);
    return true;
}

export function focusSelectedKhet() {
    if (!editor.selectedMesh) return false;
    selectMesh(editor.selectedMesh);
    return true;
}

export async function deleteSelectedKhet({ confirm = true } = {}) {
    if (!editor.selectedKhetId) return false;
    if (confirm) {
        await deleteSelected();
        return true;
    }
    const khetId = editor.selectedKhetId;
    const manager = portalRuntime.manager;
    if (manager) {
        applyPortalDefinitionsToManager(manager, removeHostedPortals(manager.definitions(), khetId));
        await portalRuntime.commitPortals();
    }
    clearSelection();
    await khetController.removeEntry(khetId);
    worldController.unloadKhet(khetId, viewerState.scene, viewerState.world);
    await refreshLoadedWorld();
    return true;
}

export function getEditableKhetMeshes() {
    return sceneObjects.filter((obj) => obj?.userData?.khetId && !obj.userData?.isAvatar);
}

export function readKhetPose(khetId) {
    const mesh = findMeshByKhetId(khetId);
    return mesh ? meshToKhetPose(mesh) : null;
}

export function applyLiveKhetWorldPose(khetId, { position, quaternion, scale } = {}) {
    const mesh = findMeshByKhetId(khetId);
    if (!mesh) return false;
    if (position) mesh.position.set(position.x, position.y, position.z);
    if (quaternion) mesh.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
    if (scale) mesh.scale.set(scale.x ?? scale[0], scale.y ?? scale[1], scale.z ?? scale[2]);
    mesh.updateMatrixWorld(true);
    if (editor.selectedKhetId === khetId && editor.boxHelper) editor.boxHelper.update();
    return true;
}

export async function commitKhetTransform(khetId, beforePose) {
    const mesh = findMeshByKhetId(khetId);
    if (!mesh || !beforePose) return false;
    selectMesh(mesh);
    const after = meshToKhetPose(mesh);
    applyPoseToKhet(khetId, after);
    recordTransform(khetId, beforePose, after);
    editor.dirty = true;
    await persistSelected();
    return true;
}

export function isSceneEditorGridVisible() {
    return Boolean(editor.gridVisible);
}

export function setSceneEditorGridVisible(visible) {
    editor.gridVisible = Boolean(visible);
    setEditGridVisible(editor.active && editor.gridVisible);
    refreshHud();
}

export async function leaveEditMode() {
    exitSceneEditor({ restoreWorld: false });
    const { returnFromEditMode } = await import('../ui/worldLifecycleUi.js');
    await returnFromEditMode();
}

export function exitSceneEditor({ restoreWorld = true } = {}) {
    if (!editor.active && !viewerState.sceneEditorActive) return;
    teardownControls();
    editor.active = false;
    editor.dirty = false;
    editor.dragBefore = null;
    viewerState.sceneEditorActive = false;
    viewerState.editorFrameHook = null;
    portalRuntime.manager?.setEditorPreview(false);
    setHudVisible(false);
    setOutlinerVisible(false);
    hideEditGrid();
    hideMaterialInspector();
    import('../runtime/interactions.js').then(({ interactionRuntime }) => {
        interactionRuntime.setEditorMarkersVisible(false);
        interactionRuntime.setGlowVisible(true);
    }).catch(() => {});
    editorHistory.clear();
    const friendsHud = document.getElementById('friends-list-hud');
    if (friendsHud) friendsHud.style.display = '';
    const infoBox = document.getElementById('info-box');
    if (infoBox) infoBox.style.display = '';
    const walkPrompt = document.getElementById('walk-prompt');
    if (walkPrompt && restoreWorld) walkPrompt.classList.remove('hidden');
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
    bindClick('world-edit-in-3d-btn', () => { setWorldEditButtonVisible(false); });
    bindClick('scene-editor-move', () => setMode('translate'));
    bindClick('scene-editor-rotate', () => setMode('rotate'));
    bindClick('scene-editor-scale', () => setMode('scale'));
    bindClick('scene-editor-snap', () => toggleSnap());
    bindClick('scene-editor-save', () => { persistSelected(); });
    bindClick('scene-editor-exit', () => { leaveEditMode(); });
    bindClick('scene-editor-undo', () => { undoEdit(); });
    bindClick('scene-editor-redo', () => { redoEdit(); });
    bindClick('scene-editor-grid', () => { toggleGrid(); });
    bindClick('scene-editor-add-portal', () => { addDemoPortals(); });
    bindClick('scene-editor-add-replicant', () => { addDemoReplicant(); });
    bindClick('scene-editor-add-screen', () => { addScreenFromDialog(); });
    bindClick('scene-editor-screen-apply', () => { applyScreenInspector(); });
    bindClick('scene-editor-drop-floor', () => { dropSelectedToFloor(); });
    bindClick('scene-editor-snap-edge', () => { snapSelectedToEdge(); });
    bindClick('scene-editor-reset-rotation', () => { resetSelectedRotation(); });
    bindEnvironmentForm(EDITOR_ENV_IDS, {
        live: true,
        persist: async (env) => {
            const before = viewerState.environment;
            const result = await persistEditorAtmosphere(env);
            if (!editor.applyingHistory && before) {
                editorHistory.push({ type: 'atmosphere', before, after: result.atmosphere || env });
                updateHistoryButtons();
            }
            return result;
        },
    });
    bindLightInspector();
    bindLightPlacement();
    bindBehaviorInspector();
    bindInteractionInspector(() => editor.selectedKhetId);
    bindPortalInspector();
    bindMaterialInspector({
        getState: currentMaterialState,
        onPreview: previewSelectedMaterial,
        onCommit: commitSelectedMaterial,
        onApplySimilar: applyCopiedMaterialToSimilar,
        onStatus: (text) => {
            const status = document.getElementById('scene-editor-status');
            if (status) status.textContent = text || '';
        },
    });
    for (const id of [
        'scene-editor-screen-url',
        'scene-editor-screen-title',
        'scene-editor-screen-mode',
        'scene-editor-screen-aspect',
        'scene-editor-screen-muted',
        'scene-editor-screen-loop',
        'scene-editor-screen-interactive',
    ]) {
        const el = document.getElementById(id);
        if (el && el.dataset.bound !== '1') {
            el.dataset.bound = '1';
            el.addEventListener('change', () => { applyScreenInspector(); });
        }
    }
    const colliderSelect = document.getElementById('scene-editor-collider');
    if (colliderSelect && colliderSelect.dataset.bound !== '1') {
        colliderSelect.dataset.bound = '1';
        colliderSelect.addEventListener('change', () => { applyColliderMode(); });
    }
    bindOutlinerChrome({
        onDuplicate: () => { duplicateSelected(); },
        onDelete: () => { deleteSelected(); },
        onToggleLibrary: () => { toggleLibraryDrawer(); },
        onCreateFolder: () => { createOutlinerFolder(); },
        onRenameFolder: () => { renameSelectedOutlinerFolder(); },
        onDeleteFolder: () => { deleteSelectedOutlinerFolder(); },
        onRenameKhet: () => { renameSelectedKhetFromOutliner(); },
    });
    bindClick('scene-editor-object-label-apply', () => {
        if (editor.selectedKhetId) {
            applyKhetLabel(editor.selectedKhetId, document.getElementById('scene-editor-object-label')?.value);
        }
    });
    const folderSelect = document.getElementById('scene-editor-object-folder');
    if (folderSelect && folderSelect.dataset.bound !== '1') {
        folderSelect.dataset.bound = '1';
        folderSelect.addEventListener('change', () => {
            if (editor.selectedKhetId) applyKhetFolder(editor.selectedKhetId, folderSelect.value);
        });
    }
    const labelInput = document.getElementById('scene-editor-object-label');
    if (labelInput && labelInput.dataset.bound !== '1') {
        labelInput.dataset.bound = '1';
        labelInput.addEventListener('change', () => {
            if (editor.selectedKhetId) applyKhetLabel(editor.selectedKhetId, labelInput.value);
        });
    }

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

function configureEditorInspectors() {
    // Inspectors read live selection through getters so they never import this coordinator.
    const host = {
        get selectedKhetId() { return editor.selectedKhetId; },
        get selectedPortalId() { return editor.selectedPortalId; },
        set selectedPortalId(value) { editor.selectedPortalId = value; },
        get selectedScreenId() { return editor.selectedScreenId; },
        get selectedLightId() { return editor.selectedLightId; },
        get selectedMesh() { return editor.selectedMesh; },
        get applyingHistory() { return editor.applyingHistory; },
        get dragBefore() { return editor.dragBefore; },
        get active() { return editor.active; },
        get orbit() { return editor.orbit; },
        markDirty() { editor.dirty = true; },
        pushHistory(command) { editorHistory.push(command); },
        updateHistoryButtons,
        selectPortal,
        selectScreen,
        selectLight,
        clearSelection,
        refreshHud,
        refreshEditorChrome,
        refreshLoadedWorld,
    };
    configurePortalInspector(host);
    configureScreenLightInspector(host);
    configureRoomActions(host);
    configureBehaviorInspector(host);
}

export function initSceneEditor() {
    configureEditorInspectors();
    bindEditorChrome();
    document.addEventListener('editor-right-tab', () => {
        if (editor.active) refreshHud();
    });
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
    setOutlinerVisible(false);
    setWorldEditButtonVisible(false);
}
