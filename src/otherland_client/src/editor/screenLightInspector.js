/**
 * Screen, light, and atmosphere inspectors for the 3D Scene Editor.
 * Pose writes update the live runtime first; history and persist stay on the host.
 */
import * as THREE from 'three';
import { viewerState } from '../runtime/sceneContext.js';
import { nodeSettings } from '../runtime/nodeState.js';
import { screenRuntime } from '../runtime/screens.js';
import { worldLightRuntime } from '../runtime/worldLights.js';
import { persistAtmosphereForNode } from '../runtime/atmospherePersist.js';
import { validateScreenUrl } from '../screens/url.js';
import { showAddScreenDialog } from '../ui/screenDialog.js';

const noop = () => {};
let host = {
    selectedScreenId: null,
    selectedLightId: null,
    selectedKhetId: null,
    selectedMesh: null,
    applyingHistory: false,
    dragBefore: null,
    active: false,
    orbit: null,
    markDirty: noop,
    pushHistory: noop,
    updateHistoryButtons: noop,
    selectScreen: noop,
    selectLight: noop,
    selectPortal: noop,
    refreshHud: noop,
    refreshEditorChrome: noop,
    refreshLoadedWorld: async () => {},
};

export function configureScreenLightInspector(nextHost) {
    host = nextHost;
}

export function setScreenInspectorVisible(visible) {
    const panel = document.getElementById('scene-editor-screen');
    if (!panel) return;
    panel.dataset.available = visible ? '1' : '0';
    const propertiesTab = document.querySelector('#scene-editor-right-tabs [data-right-tab="properties"]');
    const tabActive = !propertiesTab || propertiesTab.classList.contains('is-active');
    const show = Boolean(visible) && tabActive;
    panel.classList.toggle('hidden', !show);
    panel.style.display = show ? 'grid' : 'none';
    if (visible) {
        import('./chrome.js').then(({ setEditorRightTab }) => setEditorRightTab('properties')).catch(() => {});
    }
}

export function writeScreenInspector(screen) {
    if (!screen) {
        setScreenInspectorVisible(false);
        return;
    }
    setScreenInspectorVisible(true);
    const set = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.value = value;
    };
    const check = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.checked = Boolean(value);
    };
    set('scene-editor-screen-url', screen.definition.url || '');
    set('scene-editor-screen-title', screen.definition.title || '');
    set('scene-editor-screen-mode', screen.definition.mode || 'auto');
    set('scene-editor-screen-aspect', screen.definition.aspect || '16:9');
    check('scene-editor-screen-muted', screen.definition.muted);
    check('scene-editor-screen-loop', screen.definition.loop);
    check('scene-editor-screen-interactive', screen.definition.interactive);
}

export async function applyScreenInspector() {
    if (!host.selectedScreenId) return;
    const urlValue = document.getElementById('scene-editor-screen-url')?.value || '';
    const checked = validateScreenUrl(urlValue);
    const status = document.getElementById('scene-editor-status');
    if (!checked.ok) {
        if (status) status.textContent = checked.error;
        return;
    }
    const before = screenRuntime.snapshot(host.selectedScreenId);
    screenRuntime.manager?.updateScreen(host.selectedScreenId, {
        url: checked.url,
        title: document.getElementById('scene-editor-screen-title')?.value || '',
        mode: document.getElementById('scene-editor-screen-mode')?.value || 'auto',
        aspect: document.getElementById('scene-editor-screen-aspect')?.value || '16:9',
        muted: Boolean(document.getElementById('scene-editor-screen-muted')?.checked),
        loop: Boolean(document.getElementById('scene-editor-screen-loop')?.checked),
        interactive: Boolean(document.getElementById('scene-editor-screen-interactive')?.checked),
    });
    const after = screenRuntime.snapshot(host.selectedScreenId);
    if (before && after) {
        host.pushHistory({ type: 'screen-props', screenId: host.selectedScreenId, before, after });
        host.updateHistoryButtons();
    }
    await screenRuntime.persist();
    host.markDirty();
    host.refreshHud();
}

export function persistSelectedScreenPose() {
    if (!host.selectedScreenId || !host.selectedMesh) return;
    screenRuntime.manager?.updateScreenPose(host.selectedScreenId, {
        position: [
            host.selectedMesh.position.x,
            host.selectedMesh.position.y,
            host.selectedMesh.position.z,
        ],
        rotation: [
            host.selectedMesh.rotation.x,
            host.selectedMesh.rotation.y,
            host.selectedMesh.rotation.z,
        ],
        scale: [
            host.selectedMesh.scale.x,
            host.selectedMesh.scale.y,
            host.selectedMesh.scale.z,
        ],
    });
}

export async function persistEditorAtmosphere(env) {
    return persistAtmosphereForNode(env, {
        nodeType: nodeSettings.nodeType,
        canBuild: nodeSettings.canBuild,
        getActor: async () => {
            const { getUserNodeActor } = await import('../nodes/nodeManager.js');
            return getUserNodeActor();
        },
    });
}

export function writeLightInspector(light) {
    const panel = document.getElementById('scene-editor-light-inspector');
    if (!panel) return;
    const propertiesTab = document.querySelector('#scene-editor-right-tabs [data-right-tab="properties"]');
    const show = Boolean(light) && (!propertiesTab || propertiesTab.classList.contains('is-active'));
    panel.classList.toggle('hidden', !show);
    panel.style.display = show ? 'grid' : 'none';
    if (!light) return;
    const set = (id, value, prop = 'value') => {
        const el = document.getElementById(id);
        if (el) el[prop] = value;
    };
    set('scene-editor-light-color', light.color);
    set('scene-editor-light-intensity', light.intensity);
    set('scene-editor-light-distance', light.distance);
    set('scene-editor-light-angle', light.angle);
    set('scene-editor-light-penumbra', light.penumbra);
    set('scene-editor-light-shadow', Boolean(light.castShadow), 'checked');
    set('scene-editor-light-emissive', light.emissive);
    set('scene-editor-light-group', light.group || '');
    const spotOnly = light.kind === 'spot';
    for (const id of ['scene-editor-light-angle', 'scene-editor-light-penumbra']) {
        const el = document.getElementById(id);
        if (!el) continue;
        el.disabled = !spotOnly;
        const label = el.closest('label');
        if (label) label.style.display = spotOnly ? '' : 'none';
    }
}

export async function applyLightInspector() {
    if (!host.selectedLightId) return;
    const before = worldLightRuntime.snapshot(host.selectedLightId);
    const read = (id, fallback) => document.getElementById(id)?.value ?? fallback;
    worldLightRuntime.manager?.updateLight(host.selectedLightId, {
        color: read('scene-editor-light-color', before?.color),
        intensity: read('scene-editor-light-intensity', before?.intensity),
        distance: read('scene-editor-light-distance', before?.distance),
        angle: read('scene-editor-light-angle', before?.angle),
        penumbra: read('scene-editor-light-penumbra', before?.penumbra),
        castShadow: Boolean(document.getElementById('scene-editor-light-shadow')?.checked),
        emissive: read('scene-editor-light-emissive', before?.emissive),
        group: read('scene-editor-light-group', before?.group || ''),
    });
    const after = worldLightRuntime.snapshot(host.selectedLightId);
    if (!host.applyingHistory && before && after) {
        host.pushHistory({ type: 'light-update', lightId: host.selectedLightId, before, after });
        host.updateHistoryButtons();
    }
    await worldLightRuntime.persist();
}

export function persistSelectedLightPose() {
    if (!host.selectedLightId || !host.selectedMesh) return;
    const before = host.dragBefore || worldLightRuntime.snapshot(host.selectedLightId);
    worldLightRuntime.manager?.updateLight(host.selectedLightId, {
        position: [
            host.selectedMesh.position.x,
            host.selectedMesh.position.y,
            host.selectedMesh.position.z,
        ],
        rotation: [
            host.selectedMesh.rotation.x,
            host.selectedMesh.rotation.y,
            host.selectedMesh.rotation.z,
        ],
    });
    const after = worldLightRuntime.snapshot(host.selectedLightId);
    if (!host.applyingHistory && before && after) {
        host.pushHistory({ type: 'light-transform', lightId: host.selectedLightId, before, after });
        host.updateHistoryButtons();
    }
    worldLightRuntime.persist();
}

export function bindLightInspector() {
    for (const id of [
        'scene-editor-light-color',
        'scene-editor-light-intensity',
        'scene-editor-light-distance',
        'scene-editor-light-angle',
        'scene-editor-light-penumbra',
        'scene-editor-light-shadow',
        'scene-editor-light-emissive',
        'scene-editor-light-group',
    ]) {
        const el = document.getElementById(id);
        if (!el || el.dataset.bound === '1') continue;
        el.dataset.bound = '1';
        el.addEventListener('change', () => { applyLightInspector(); });
        el.addEventListener('input', () => { applyLightInspector(); });
    }
}

export function bindLightPlacement() {
    document.querySelectorAll('[data-place-light]').forEach((button) => {
        if (button.dataset.bound === '1') return;
        button.dataset.bound = '1';
        button.addEventListener('click', () => { placeLightFixture(button.dataset.placeLight); });
    });
}

export async function placeLightFixture(fixture) {
    worldLightRuntime.ensure();
    const camera = viewerState.camera;
    const forward = new THREE.Vector3(0, 0, -1);
    if (camera) camera.getWorldDirection(forward);
    const placed = worldLightRuntime.definitions().length;
    const pose = {
        fixture,
        position: camera
            ? [
                camera.position.x + forward.x * 3 + placed * 0.7,
                Math.max(1.2, camera.position.y + forward.y * 3 - 0.4),
                camera.position.z + forward.z * 3,
            ]
            : [placed * 0.7, 1.6, 0],
    };
    const light = worldLightRuntime.placeFixture(fixture, pose);
    host.pushHistory({ type: 'light-add', light: worldLightRuntime.snapshot(light.lightId) });
    await worldLightRuntime.persist();
    if (light?.group) host.selectLight(light.group);
    const status = document.getElementById('scene-editor-status');
    if (status) status.textContent = `Placed ${fixture}`;
    host.refreshEditorChrome();
}

export async function addScreenFromDialog() {
    await screenRuntime.ensureModules();
    screenRuntime.ensure();
    const values = await showAddScreenDialog();
    if (!values) return;
    const screen = screenRuntime.placeInFrontOfCamera(values);
    host.pushHistory({ type: 'screen-add', screen: screenRuntime.snapshot(screen.id) });
    await screenRuntime.persist();
    const status = document.getElementById('scene-editor-status');
    if (status) status.textContent = 'Placed screen';
    host.refreshEditorChrome();
    host.selectScreen(screen.group);
}
