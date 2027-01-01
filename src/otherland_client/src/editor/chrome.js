/**
 * Docked Editor Mode chrome: top bar, left/right panels, and viewport framing.
 * Live-world HUD stays hidden while this chrome is active.
 */
import { nodeSettings } from '../runtime/nodeState.js';
import { viewerState } from '../runtime/sceneContext.js';

const LEFT_TABS = ['outliner', 'library', 'lights', 'add'];
const RIGHT_TABS = ['transform', 'material', 'properties', 'atmosphere'];

let leftTab = 'outliner';
let rightTab = 'transform';
let leftCollapsed = false;

function editorWorldTitle() {
    if (nodeSettings.nodeType === 0) return 'TreeHouse';
    if (nodeSettings.nodeType === 1) return "Friend's TreeHouse";
    if (nodeSettings.nodeType === 2) return 'My Node';
    return nodeSettings.nodeOwner ? `Node of ${nodeSettings.nodeOwner}` : 'World';
}

/**
 * Editor viewport metrics.
 * @param {*} view
 * @returns {void}
 */
export function editorViewportMetrics(view = globalThis.window || { innerWidth: 1280, innerHeight: 800 }) {
    const width = Number(view.innerWidth) || 1280;
    const height = Number(view.innerHeight) || 800;
    const top = 56;
    const left = leftCollapsed ? 44 : (width <= 900 ? 220 : 280);
    const right = width <= 900 ? 240 : 320;
    return {
        top,
        left,
        right,
        width: Math.max(160, width - left - right),
        height: Math.max(160, height - top),
    };
}

/**
 * Sync editor viewport.
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function syncEditorViewport() {
    if (!viewerState.renderer || !viewerState.camera) return;
    if (!viewerState.sceneEditorActive) {
        viewerState.camera.aspect = window.innerWidth / window.innerHeight;
        viewerState.camera.updateProjectionMatrix();
        viewerState.renderer.setSize(window.innerWidth, window.innerHeight);
        const canvas = viewerState.canvas || document.getElementById('canvas');
        if (canvas) {
            canvas.style.top = '';
            canvas.style.left = '';
            canvas.style.width = '';
            canvas.style.height = '';
        }
        return;
    }
    const metrics = editorViewportMetrics();
    viewerState.camera.aspect = metrics.width / metrics.height;
    viewerState.camera.updateProjectionMatrix();
    viewerState.renderer.setSize(metrics.width, metrics.height, false);
    const canvas = viewerState.canvas || document.getElementById('canvas');
    if (canvas) {
        canvas.style.position = 'fixed';
        canvas.style.top = `${metrics.top}px`;
        canvas.style.left = `${metrics.left}px`;
        canvas.style.width = `${metrics.width}px`;
        canvas.style.height = `${metrics.height}px`;
    }
}

function hideLiveWorldHud() {
    for (const id of [
        'guiLayer',
        'presence-radar',
        'walk-prompt',
        'mobile-controls',
        'screen-visitor-hud',
        'info-box',
    ]) {
        const el = document.getElementById(id);
        if (!el) continue;
        el.classList.add('hidden');
        el.style.display = 'none';
    }
}

/**
 * Set editor mode chrome.
 * @param {boolean} active
 * @returns {void}
 * Side effect: Touches the DOM.
 */
export function setEditorModeChrome(active) {
    document.body?.classList.toggle('editor-mode-active', Boolean(active));
    document.body?.classList.toggle('editor-left-collapsed', Boolean(active) && leftCollapsed);
    if (active) {
        hideLiveWorldHud();
        const title = document.getElementById('scene-editor-title');
        if (title) title.textContent = editorWorldTitle();
        const badge = document.getElementById('scene-editor-mode-badge');
        if (badge) badge.textContent = 'Editing';
        applyLeftTab(leftTab);
        applyRightTab(rightTab);
    }
    syncEditorViewport();
}

function applyLeftTab(tab) {
    leftTab = LEFT_TABS.includes(tab) ? tab : 'outliner';
    document.querySelectorAll('#scene-editor-left-tabs [data-left-tab]').forEach((button) => {
        button.classList.toggle('is-active', button.dataset.leftTab === leftTab);
    });
    document.querySelectorAll('#scene-editor-left-body [data-left-panel]').forEach((panel) => {
        const on = panel.dataset.leftPanel === leftTab;
        panel.classList.toggle('hidden', !on);
        panel.style.display = on ? 'block' : 'none';
    });
}

function applyRightTab(tab) {
    rightTab = RIGHT_TABS.includes(tab) ? tab : 'transform';
    document.querySelectorAll('#scene-editor-right-tabs [data-right-tab]').forEach((button) => {
        button.classList.toggle('is-active', button.dataset.rightTab === rightTab);
    });
    const transform = document.getElementById('scene-editor-transform-panel');
    const material = document.getElementById('scene-editor-material');
    const properties = document.getElementById('scene-editor-screen');
    const objectProperties = document.getElementById('scene-editor-object-properties');
    const interactions = document.getElementById('scene-editor-interactions');
    const atmosphere = document.getElementById('scene-editor-atmosphere-panel');
    if (transform) transform.classList.toggle('hidden', rightTab !== 'transform');
    if (material) {
        const showMaterial = rightTab === 'material' && material.dataset.available !== '0';
        material.classList.toggle('hidden', !showMaterial);
        material.style.display = showMaterial ? 'flex' : 'none';
    }
    if (properties) {
        const showProperties = rightTab === 'properties';
        properties.classList.toggle('hidden', !showProperties);
        properties.style.display = showProperties ? 'grid' : 'none';
    }
    if (objectProperties) {
        const showObject = rightTab === 'properties' && objectProperties.dataset.available !== '0';
        objectProperties.classList.toggle('hidden', !showObject);
        objectProperties.style.display = showObject ? 'flex' : 'none';
    }
    if (interactions) {
        const showInteractions = rightTab === 'properties' && interactions.dataset.available !== '0';
        interactions.classList.toggle('hidden', !showInteractions);
        interactions.style.display = showInteractions ? 'flex' : 'none';
    }
    if (atmosphere) {
        atmosphere.classList.toggle('hidden', rightTab !== 'atmosphere');
        atmosphere.style.display = rightTab === 'atmosphere' ? 'block' : 'none';
    }
    const lightInspector = document.getElementById('scene-editor-light-inspector');
    if (lightInspector && rightTab !== 'properties') {
        lightInspector.classList.add('hidden');
        lightInspector.style.display = 'none';
    }
}

/**
 * Set editor left tab.
 * @param {*} tab
 * @returns {void}
 */
export function setEditorLeftTab(tab) {
    applyLeftTab(tab);
}

/**
 * Set editor right tab.
 * @param {*} tab
 * @returns {void}
 */
export function setEditorRightTab(tab) {
    applyRightTab(tab);
}

/**
 * Toggle editor left collapsed.
 * @returns {void}
 * Side effect: Touches the DOM.
 */
export function toggleEditorLeftCollapsed() {
    leftCollapsed = !leftCollapsed;
    document.body?.classList.toggle('editor-left-collapsed', leftCollapsed);
    const button = document.getElementById('scene-editor-left-collapse');
    if (button) button.textContent = leftCollapsed ? '›' : '‹';
    syncEditorViewport();
}

/**
 * Bind editor chrome.
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function bindEditorChrome() {
    document.querySelectorAll('#scene-editor-left-tabs [data-left-tab]').forEach((button) => {
        if (button.dataset.bound === '1') return;
        button.dataset.bound = '1';
        button.addEventListener('click', () => applyLeftTab(button.dataset.leftTab));
    });
    document.querySelectorAll('#scene-editor-right-tabs [data-right-tab]').forEach((button) => {
        if (button.dataset.bound === '1') return;
        button.dataset.bound = '1';
        button.addEventListener('click', () => {
            applyRightTab(button.dataset.rightTab);
            document.dispatchEvent(new CustomEvent('editor-right-tab', { detail: button.dataset.rightTab }));
        });
    });
    const collapse = document.getElementById('scene-editor-left-collapse');
    if (collapse && collapse.dataset.bound !== '1') {
        collapse.dataset.bound = '1';
        collapse.addEventListener('click', toggleEditorLeftCollapsed);
    }
    const lights = document.getElementById('scene-editor-add-light');
    if (lights && lights.dataset.bound !== '1') {
        lights.dataset.bound = '1';
        lights.addEventListener('click', () => applyLeftTab('lights'));
    }
    if (typeof window !== 'undefined' && !window.__editorChromeResizeBound) {
        window.__editorChromeResizeBound = true;
        window.addEventListener('resize', () => {
            if (viewerState.sceneEditorActive) syncEditorViewport();
        });
    }
}
