/**
 * Contextual live-world action hints for pointer-lock play.
 * Pure resolver is exported for unit tests; the HUD updater reads runtime state.
 */
import * as THREE from 'three';
import { avatarState } from '../avatars/avatar.js';
import { sceneObjects, viewerState } from '../runtime/sceneContext.js';

export const LIVE_KEY_LEGEND = '[Tab] Chat · [P] Portal · [,/.] Map Zoom';

const BEHAVIOR_RANGE = 3.2;
const PORTAL_DOOR_RANGE = 2.4;
const MOBILE_PORTAL_RANGE = 2.8;

/**
 * Behavior hint label.
 * @param {*} behavior
 * @param {object} state
 * @returns {void}
 */
export function behaviorHintLabel(behavior, state = {}) {
    const type = behavior?.type || '';
    if (type === 'seat') return 'Sit on Chair';
    if (type === 'door') return state.open ? 'Close Door' : 'Open Door';
    if (type === 'light_switch') return state.on === false ? 'Turn Light On' : 'Toggle Light';
    if (type === 'teleport_pad') return 'Use Teleport';
    if (type === 'info_sign') return 'Read Sign';
    return 'Interact';
}

/**
 * Resolve action hint.
 * @param {object} options Fields: seated, behavior, behaviorState, portalDoor, mobilePortal, interaction, holdingObject.
 * @returns {void}
 */
export function resolveActionHint({
    seated = false,
    behavior = null,
    behaviorState = null,
    portalDoor = null,
    mobilePortal = null,
    interaction = null,
    holdingObject = false,
} = {}) {
    if (seated) {
        return { text: '[W/A/S/D] or [Space] Stand up', kind: 'seat' };
    }
    if (behavior && behavior.type && behavior.type !== 'none') {
        return { text: `[E] ${behaviorHintLabel(behavior, behaviorState || {})}`, kind: 'behavior' };
    }
    if (portalDoor) {
        const dest = portalDoor.destinationLabel || portalDoor.name || 'portal';
        return { text: `[F] Enter ${dest}`, kind: 'portal-door' };
    }
    if (mobilePortal) {
        const dest = mobilePortal.destinationLabel || mobilePortal.name || 'destination';
        return { text: `Walk through to ${dest}`, kind: 'mobile-portal' };
    }
    if (holdingObject) {
        return { text: '[F] Place object', kind: 'place' };
    }
    if (interaction) {
        if (interaction.readOnly) {
            return {
                text: interaction.text || 'Guests can look around, but cannot use world interactions.',
                kind: 'interaction-readonly',
            };
        }
        const action = interaction.label || interaction.action || 'Interact';
        return { text: `[E] ${action}`, kind: 'interaction' };
    }
    return null;
}

function asVec3(value) {
    if (!value) return { x: 0, y: 0, z: 0 };
    if (Array.isArray(value)) return { x: value[0] || 0, y: value[1] || 0, z: value[2] || 0 };
    return { x: value.x || 0, y: value.y || 0, z: value.z || 0 };
}

function distanceXZ(a, b) {
    const left = asVec3(a);
    const right = asVec3(b);
    return Math.hypot(left.x - right.x, left.z - right.z);
}

const worldPositionScratch = new THREE.Vector3();

function worldPositionOf(object) {
    if (!object) return null;
    if (typeof object.getWorldPosition === 'function') {
        object.updateMatrixWorld?.(true);
        object.getWorldPosition(worldPositionScratch);
        return { x: worldPositionScratch.x, y: worldPositionScratch.y, z: worldPositionScratch.z };
    }
    const position = object.position;
    if (!position) return null;
    return { x: position.x || 0, y: position.y || 0, z: position.z || 0 };
}

/**
 * Player world position.
 * @returns {*}
 */
export function playerWorldPosition() {
    return worldPositionOf(avatarState.avatarMesh)
        || worldPositionOf(viewerState.playerRig)
        || worldPositionOf(viewerState.camera)
        || null;
}

function findKhetMesh(khetId) {
    return sceneObjects.find((obj) => obj?.userData?.khetId === khetId) || null;
}

function nearestBehavior(runtime, position) {
    if (!runtime || !position) return null;
    let best = null;
    let bestDist = BEHAVIOR_RANGE;
    for (const behavior of runtime.behaviors?.values?.() || []) {
        if (!behavior || behavior.type === 'none') continue;
        const mesh = findKhetMesh(behavior.khetId);
        if (!mesh) continue;
        const dist = distanceXZ(position, mesh.position);
        if (dist <= bestDist) {
            best = { behavior, state: runtime.states?.get?.(behavior.khetId) || {} };
            bestDist = dist;
        }
    }
    return best;
}

function nearestPortals(manager, position) {
    if (!manager || !position) return { door: null, mobile: null };
    let door = null;
    let doorDist = PORTAL_DOOR_RANGE;
    let mobile = null;
    let mobileDist = MOBILE_PORTAL_RANGE;
    for (const portal of manager.portals?.values?.() || []) {
        const definition = portal.definition || portal;
        const dist = manager.playerDistance
            ? manager.playerDistance(portal, position)
            : distanceXZ(position, portal.position || definition.position);
        if (definition.mobile && dist <= mobileDist) {
            mobile = definition;
            mobileDist = dist;
        } else if (definition.mode === 'door' && portal.open && dist <= doorDist) {
            door = definition;
            doorDist = dist;
        }
    }
    return { door, mobile };
}

let toastUntil = 0;
let toastText = '';

/**
 * Show action toast.
 * @param {string} message
 * @param {Array} durationMs
 * @returns {void}
 */
export function showActionToast(message, durationMs = 2200) {
    toastText = String(message || '');
    toastUntil = Date.now() + durationMs;
    renderActionHint({ text: toastText, kind: 'toast' });
}

/**
 * Action toast active.
 * @returns {*}
 */
export function actionToastActive() {
    return Date.now() < toastUntil && Boolean(toastText);
}

function hintElement() {
    return typeof document === 'undefined' ? null : document.getElementById('interactionHint');
}

function legendElement() {
    return typeof document === 'undefined' ? null : document.getElementById('live-key-legend');
}

/**
 * Render action hint.
 * @param {*} hint
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function renderActionHint(hint) {
    const el = hintElement();
    if (!el) return;
    if (!hint?.text) {
        el.textContent = '';
        el.classList.remove('is-visible');
        el.style.display = 'none';
        return;
    }
    el.textContent = hint.text;
    el.classList.add('is-visible');
    el.style.display = 'block';
}

/**
 * Set live key legend visible.
 * @param {boolean} visible
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function setLiveKeyLegendVisible(visible) {
    const legend = legendElement();
    if (!legend) return;
    const walk = typeof document === 'undefined' ? null : document.getElementById('walk-prompt');
    const walkVisible = Boolean(walk && !walk.classList.contains('hidden') && walk.hidden !== true);
    const show = Boolean(visible) && !walkVisible;
    legend.classList.toggle('hidden', !show);
    legend.hidden = !show;
}

/**
 * Update action hints.
 * @returns {Promise<object>}
 * Side effect: Touches the DOM.
 */
export async function updateActionHints() {
    if (typeof document === 'undefined') return null;
    const gui = document.getElementById('guiLayer');
    const live = Boolean(gui && gui.style.display !== 'none' && !viewerState.sceneEditorActive);
    setLiveKeyLegendVisible(live);
    if (!live) {
        renderActionHint(null);
        return null;
    }
    if (actionToastActive()) {
        renderActionHint({ text: toastText, kind: 'toast' });
        return { text: toastText, kind: 'toast' };
    }

    const position = playerWorldPosition();
    let behaviorRuntime = null;
    let portalRuntime = null;
    try {
        ({ behaviorRuntime } = await import('../runtime/behaviors.js'));
    } catch { /* hints still resolve portals */ }
    try {
        ({ portalRuntime } = await import('../runtime/portals.js'));
    } catch { /* hints still resolve behaviors */ }

    const nearbyBehavior = nearestBehavior(behaviorRuntime, position);
    const portals = nearestPortals(portalRuntime?.manager, position);
    let interactionHint = null;
    try {
        const { hintForActiveInteraction } = await import('../runtime/interactions.js');
        interactionHint = hintForActiveInteraction();
    } catch { /* hints still resolve portals and seats */ }
    const hint = resolveActionHint({
        seated: Boolean(behaviorRuntime?.seatedKhetId),
        behavior: interactionHint ? null : nearbyBehavior?.behavior || null,
        behaviorState: nearbyBehavior?.state || null,
        portalDoor: portals.door,
        mobilePortal: portals.mobile,
        interaction: interactionHint
            ? {
                label: interactionHint.point?.label,
                readOnly: interactionHint.kind === 'interaction-readonly',
                text: interactionHint.text,
            }
            : null,
        holdingObject: Boolean(avatarState.hasObjectPickedUp),
    });
    renderActionHint(hint);
    return hint;
}
