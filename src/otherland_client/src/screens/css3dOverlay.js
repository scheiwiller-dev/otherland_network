/**
 * CSS3D overlay aligned to the main WebGL camera for webpage and embed screens.
 * The overlay ignores pointer events unless a screen is marked interactive.
 */
import * as THREE from 'three';
import { CSS3DObject, CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';

export const IFRAME_SANDBOX = 'allow-scripts allow-same-origin allow-presentation allow-popups';
export const IFRAME_ALLOW = 'autoplay; fullscreen; encrypted-media';
export const CSS3D_PIXEL_WIDTH = 1280;

const _position = new THREE.Vector3();
const _quaternion = new THREE.Quaternion();
const _scale = new THREE.Vector3();

/**
 * Create css3d renderer.
 * @param {*} doc
 * @returns {*|null}
 */
export function createCss3dRenderer(doc = globalThis.document) {
    if (!doc || typeof doc.createElement !== 'function') return null;
    const renderer = new CSS3DRenderer();
    renderer.domElement.className = 'screen-css3d-layer';
    renderer.domElement.style.position = 'fixed';
    renderer.domElement.style.inset = '0';
    renderer.domElement.style.pointerEvents = 'none';
    renderer.domElement.style.zIndex = '2';
    if (doc.body && !renderer.domElement.parentNode) {
        doc.body.appendChild(renderer.domElement);
    }
    return renderer;
}

/**
 * Create screen iframe.
 * @param {number} definition
 * @param {string} displayUrl
 * @param {*} doc
 * @returns {*|null}
 */
export function createScreenIframe(definition, displayUrl, doc = globalThis.document) {
    if (!doc || typeof doc.createElement !== 'function') return null;
    const iframe = doc.createElement('iframe');
    iframe.className = 'screen-css3d-frame';
    iframe.setAttribute('sandbox', IFRAME_SANDBOX);
    iframe.setAttribute('referrerpolicy', 'no-referrer');
    iframe.referrerPolicy = 'no-referrer';
    iframe.setAttribute('allow', IFRAME_ALLOW);
    iframe.setAttribute('loading', 'eager');
    iframe.title = definition?.title || 'In-world screen';
    iframe.src = displayUrl || 'about:blank';
    const aspect = (definition?.width || 1.6) / Math.max(definition?.height || 0.9, 0.01);
    iframe.style.width = `${CSS3D_PIXEL_WIDTH}px`;
    iframe.style.height = `${Math.round(CSS3D_PIXEL_WIDTH / aspect)}px`;
    iframe.style.border = '0';
    iframe.style.background = '#05080c';
    iframe.style.pointerEvents = definition?.interactive ? 'auto' : 'none';
    return iframe;
}

/**
 * Create css3d screen object.
 * @param {*} element
 * @param {number} definition
 * @returns {*}
 */
export function createCss3dScreenObject(element, definition) {
    const object = new CSS3DObject(element);
    const width = definition?.width || 1.6;
    object.userData.baseScale = width / CSS3D_PIXEL_WIDTH;
    object.scale.setScalar(object.userData.baseScale);
    object.userData.screenId = definition?.id;
    return object;
}

/**
 * Sync css3d object.
 * @param {*} cssObject
 * @param {*} group
 * @returns {*}
 */
export function syncCss3dObject(cssObject, group) {
    if (!cssObject || !group) return;
    group.updateMatrixWorld(true);
    group.matrixWorld.decompose(_position, _quaternion, _scale);
    cssObject.position.copy(_position);
    cssObject.quaternion.copy(_quaternion);
    const base = cssObject.userData.baseScale || 1;
    cssObject.scale.set(base * _scale.x, base * _scale.y, base * _scale.z);
}

/**
 * Resize css3d renderer.
 * @param {*} renderer
 * @param {number} width
 * @param {number} height
 * @returns {*}
 */
export function resizeCss3dRenderer(renderer, width, height) {
    if (!renderer) return;
    renderer.setSize(width, height);
}

/**
 * Set css3d visible.
 * @param {*} renderer
 * @param {boolean} visible
 * @returns {*}
 */
export function setCss3dVisible(renderer, visible) {
    if (!renderer?.domElement) return;
    renderer.domElement.style.display = visible ? 'block' : 'none';
}

/**
 * Create css3d scene.
 * @returns {*}
 */
export function createCss3dScene() {
    return new THREE.Scene();
}

/**
 * Set iframe interactive.
 * @param {*} iframe
 * @param {*} interactive
 * @returns {*}
 */
export function setIframeInteractive(iframe, interactive) {
    if (!iframe) return;
    iframe.style.pointerEvents = interactive ? 'auto' : 'none';
}
