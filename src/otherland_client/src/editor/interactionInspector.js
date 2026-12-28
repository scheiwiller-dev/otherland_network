/**
 * Properties-inspector UI for unified interaction points and the legacy per-khet behavior form.
 * Interaction points are the live model; the legacy form still writes through behaviorRuntime
 * and then bridges into the interaction list.
 */
import { showConfirmDialog } from '../ui/dialogs.js';
import {
    DEFAULT_INTERACTION_RANGE,
    DEFAULT_LOCAL_OFFSET,
    INTERACTION_BEHAVIOR_TYPES,
    normalizeInteractionPoint,
} from '../interactions/definition.js';
import {
    customEmitEventName,
    DEFAULT_EMISSIVE_COLOR,
    DEFAULT_LUMINOSITY,
    emitEventKind,
} from '../interactions/emitEvents.js';
import { listTargetPickerOptions } from '../interactions/targetPicker.js';

function el(id) {
    return typeof document === 'undefined' ? null : document.getElementById(id);
}

function setValue(id, value) {
    const node = el(id);
    if (node) node.value = value;
}

function readValue(id, fallback = '') {
    return el(id)?.value ?? fallback;
}

function show(node, visible, display = 'grid') {
    if (!node) return;
    node.classList.toggle('hidden', !visible);
    node.style.display = visible ? display : 'none';
}

function currentActionKind() {
    return readValue('scene-editor-interaction-action-kind', 'behavior');
}

function currentBehaviorType() {
    return readValue('scene-editor-interaction-behavior-type', 'door');
}

function currentEmitEvent() {
    return readValue('scene-editor-interaction-emit-event', 'toggle_emissive');
}

async function populateTargetPicker(selectedId = '') {
    const select = el('scene-editor-interaction-emit-target');
    if (!select || typeof document === 'undefined') return;
    let khets = {};
    let lights = [];
    try {
        const { khetController } = await import('../khet/controller.js');
        khets = khetController.khets || {};
    } catch { /* editor may open before khets exist */ }
    try {
        const { worldLightRuntime } = await import('../runtime/worldLights.js');
        lights = worldLightRuntime.definitions();
    } catch { /* lights are optional */ }
    const options = listTargetPickerOptions({ khets, lights });
    select.replaceChildren();
    const empty = document.createElement('option');
    empty.value = '';
    empty.textContent = 'Select object';
    select.appendChild(empty);
    for (const item of options) {
        const option = document.createElement('option');
        option.value = item.id;
        option.textContent = item.label;
        select.appendChild(option);
    }
    if (selectedId && ![...select.options].some((option) => option.value === selectedId)) {
        const missing = document.createElement('option');
        missing.value = selectedId;
        missing.textContent = selectedId;
        select.appendChild(missing);
    }
    select.value = selectedId || '';
}

export function writeInteractionInspector(khetId, selectedId = null) {
    const panel = el('scene-editor-interactions');
    const empty = el('scene-editor-interaction-empty');
    const body = el('scene-editor-interaction-body');
    if (!panel) return;
    const showPanel = Boolean(khetId);
    panel.dataset.available = showPanel ? '1' : '0';
    const propertiesTab = document.querySelector('#scene-editor-right-tabs [data-right-tab="properties"]');
    const tabActive = !propertiesTab || propertiesTab.classList.contains('is-active');
    show(panel, showPanel && tabActive, 'flex');
    if (!showPanel) return;
    import('../runtime/interactions.js').then(({ interactionRuntime }) => {
        const points = interactionRuntime.listForKhet(khetId);
        const selected = points.find((point) => point.id === selectedId)
            || points.find((point) => point.id === interactionRuntime.selectedId)
            || points[0]
            || null;
        if (empty) {
            empty.textContent = points.length
                ? ''
                : 'No interaction points on this object.';
            empty.classList.toggle('hidden', points.length > 0);
        }
        show(body, true, 'flex');
        renderInteractionList(points, selected?.id || null);
        writeInteractionForm(selected);
        populateTargetPicker(selected?.action?.targetKhetId || '');
        if (selected) interactionRuntime.selectPoint(selected.id);
    }).catch(() => {});
}

function renderInteractionList(points, selectedId) {
    const list = el('scene-editor-interaction-list');
    if (!list) return;
    list.replaceChildren();
    for (const point of points) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'scene-editor-interaction-item';
        button.dataset.interactionId = point.id;
        button.classList.toggle('is-active', point.id === selectedId);
        button.textContent = point.label || point.id;
        button.addEventListener('click', () => {
            import('../runtime/interactions.js').then(({ interactionRuntime }) => {
                interactionRuntime.selectPoint(point.id);
                writeInteractionInspector(point.khetId, point.id);
            }).catch(() => {});
        });
        list.appendChild(button);
    }
}

function writeInteractionForm(point) {
    const form = el('scene-editor-interaction-form');
    show(form, Boolean(point), 'grid');
    if (!point) return;
    setValue('scene-editor-interaction-id', point.id);
    setValue('scene-editor-interaction-label', point.label);
    setValue('scene-editor-interaction-offset-x', point.localOffset[0]);
    setValue('scene-editor-interaction-offset-y', point.localOffset[1]);
    setValue('scene-editor-interaction-offset-z', point.localOffset[2]);
    setValue('scene-editor-interaction-range', point.range);
    setValue('scene-editor-interaction-trigger', point.trigger);
    setValue('scene-editor-interaction-action-kind', point.action.kind);
    setValue('scene-editor-interaction-behavior-type', point.action.behaviorType || 'door');
    setValue('scene-editor-interaction-door-motion', point.action.doorMotion || 'swing');
    setValue('scene-editor-interaction-autoclose', point.action.autoCloseMs || 0);
    setValue('scene-editor-interaction-light-ids', (point.action.lightIds || []).join(', '));
    setValue('scene-editor-interaction-light-group', point.action.lightGroup || '');
    setValue('scene-editor-interaction-seat-height', point.action.seatHeight ?? 0.45);
    setValue('scene-editor-interaction-seat-facing', point.action.seatFacing ?? 0);
    setValue('scene-editor-interaction-tp-x', point.action.targetPosition?.[0] ?? 0);
    setValue('scene-editor-interaction-tp-y', point.action.targetPosition?.[1] ?? 0);
    setValue('scene-editor-interaction-tp-z', point.action.targetPosition?.[2] ?? 2);
    setValue('scene-editor-interaction-tp-yaw', ((point.action.targetRotation?.[1] || 0) * 180) / Math.PI);
    setValue('scene-editor-interaction-title', point.action.title || '');
    setValue('scene-editor-interaction-text', point.action.text || '');
    const emitKind = emitEventKind(point.action.event);
    setValue('scene-editor-interaction-emit-event', point.action.kind === 'emit' ? emitKind : 'toggle_emissive');
    setValue('scene-editor-interaction-emit-custom', customEmitEventName(point.action.event));
    setValue('scene-editor-interaction-emit-target', point.action.targetKhetId || '');
    setValue('scene-editor-interaction-emit-group', point.action.targetGroup || '');
    const intensity = point.action.payload?.intensity ?? DEFAULT_LUMINOSITY;
    setValue('scene-editor-interaction-emit-intensity', intensity);
    setValue('scene-editor-interaction-emit-intensity-num', intensity);
    setValue('scene-editor-interaction-emit-color', point.action.payload?.color || DEFAULT_EMISSIVE_COLOR);
    setValue('scene-editor-interaction-script-handler', point.action.handler || '');
    const persist = el('scene-editor-interaction-persist');
    if (persist) persist.checked = Boolean(point.persistState);
    refreshInteractionFieldVisibility();
}

export function refreshInteractionFieldVisibility() {
    const kind = currentActionKind();
    const behaviorType = currentBehaviorType();
    document.querySelectorAll('[data-interaction-kind]').forEach((section) => {
        section.style.display = section.dataset.interactionKind === kind ? 'grid' : 'none';
    });
    document.querySelectorAll('[data-interaction-behavior]').forEach((section) => {
        const on = kind === 'behavior' && section.dataset.interactionBehavior === behaviorType;
        section.style.display = on ? 'grid' : 'none';
    });
    const emitEvent = currentEmitEvent();
    document.querySelectorAll('[data-interaction-emit]').forEach((section) => {
        const key = section.dataset.interactionEmit;
        const on = kind === 'emit' && (
            (key === 'luminosity' && (emitEvent === 'toggle_emissive' || emitEvent === 'set_luminosity'))
            || (key === 'custom' && emitEvent === 'custom')
        );
        section.style.display = on ? 'grid' : 'none';
    });
}

export function luminosityPayloadFromForm({
    intensity,
    color,
    existingPayload = null,
} = {}) {
    const next = existingPayload && typeof existingPayload === 'object'
        ? { ...existingPayload }
        : {};
    next.intensity = intensity;
    next.color = color;
    return next;
}

function readInteractionForm(khetId, existingPayload = null) {
    const kind = currentActionKind();
    const yawDeg = Number(readValue('scene-editor-interaction-tp-yaw', 0));
    const emitKind = currentEmitEvent();
    const customName = readValue('scene-editor-interaction-emit-custom', '').trim();
    const emitEvent = emitKind === 'custom'
        ? (customName || 'custom')
        : emitKind;
    const intensity = readValue(
        'scene-editor-interaction-emit-intensity-num',
        readValue('scene-editor-interaction-emit-intensity', DEFAULT_LUMINOSITY),
    );
    const action = kind === 'emit'
        ? {
            kind: 'emit',
            event: emitEvent,
            targetKhetId: readValue('scene-editor-interaction-emit-target', ''),
            targetGroup: readValue('scene-editor-interaction-emit-group', ''),
            payload: (emitKind === 'toggle_emissive' || emitKind === 'set_luminosity')
                ? luminosityPayloadFromForm({
                    intensity,
                    color: readValue('scene-editor-interaction-emit-color', DEFAULT_EMISSIVE_COLOR),
                    existingPayload,
                })
                : undefined,
        }
        : kind === 'script'
            ? {
                kind: 'script',
                handler: readValue('scene-editor-interaction-script-handler', ''),
            }
            : {
                kind: 'behavior',
                behaviorType: currentBehaviorType(),
                doorMotion: readValue('scene-editor-interaction-door-motion', 'swing'),
                autoCloseMs: readValue('scene-editor-interaction-autoclose', 0),
                lightIds: readValue('scene-editor-interaction-light-ids', ''),
                lightGroup: readValue('scene-editor-interaction-light-group', ''),
                seatHeight: readValue('scene-editor-interaction-seat-height', 0.45),
                seatFacing: readValue('scene-editor-interaction-seat-facing', 0),
                targetPosition: [
                    readValue('scene-editor-interaction-tp-x', 0),
                    readValue('scene-editor-interaction-tp-y', 0),
                    readValue('scene-editor-interaction-tp-z', 2),
                ],
                targetRotation: [0, (Number.isFinite(yawDeg) ? yawDeg : 0) * Math.PI / 180, 0],
                title: readValue('scene-editor-interaction-title', ''),
                text: readValue('scene-editor-interaction-text', ''),
            };
    return normalizeInteractionPoint({
        id: readValue('scene-editor-interaction-id', ''),
        khetId,
        label: readValue('scene-editor-interaction-label', ''),
        localOffset: [
            readValue('scene-editor-interaction-offset-x', DEFAULT_LOCAL_OFFSET[0]),
            readValue('scene-editor-interaction-offset-y', DEFAULT_LOCAL_OFFSET[1]),
            readValue('scene-editor-interaction-offset-z', DEFAULT_LOCAL_OFFSET[2]),
        ],
        range: readValue('scene-editor-interaction-range', DEFAULT_INTERACTION_RANGE),
        trigger: readValue('scene-editor-interaction-trigger', 'use'),
        action,
        persistState: Boolean(el('scene-editor-interaction-persist')?.checked),
    });
}

export async function applyInteractionInspector(khetId) {
    if (!khetId || !readValue('scene-editor-interaction-id', '')) return null;
    const { interactionRuntime, persistInteractions } = await import('../runtime/interactions.js');
    const existing = interactionRuntime.get(readValue('scene-editor-interaction-id', ''));
    const next = interactionRuntime.setPoint(readInteractionForm(khetId, existing?.action?.payload || null));
    writeInteractionInspector(khetId, next?.id);
    await persistInteractions();
    return next;
}

export async function addInteractionPoint(khetId) {
    if (!khetId) return null;
    const { interactionRuntime, persistInteractions } = await import('../runtime/interactions.js');
    const created = interactionRuntime.addPoint(khetId, {
        label: 'Interact',
        action: { kind: 'behavior', behaviorType: INTERACTION_BEHAVIOR_TYPES[0] },
    });
    writeInteractionInspector(khetId, created?.id);
    await persistInteractions();
    return created;
}

export async function removeSelectedInteractionPoint(khetId) {
    const id = readValue('scene-editor-interaction-id', '');
    if (!khetId || !id) return false;
    const confirmed = await showConfirmDialog({
        title: 'Remove interaction point',
        message: 'Remove this interaction point from the selected object?',
        confirmLabel: 'Remove',
        danger: true,
    });
    if (!confirmed) return false;
    const { interactionRuntime, persistInteractions } = await import('../runtime/interactions.js');
    interactionRuntime.removePoint(id);
    writeInteractionInspector(khetId);
    await persistInteractions();
    return true;
}

export function bindInteractionInspector(getKhetId) {
    const bind = (id, eventName, handler) => {
        const node = el(id);
        if (!node || node.dataset.bound === '1') return;
        node.dataset.bound = '1';
        node.addEventListener(eventName, handler);
    };
    bind('scene-editor-interaction-add', 'click', () => addInteractionPoint(getKhetId()));
    bind('scene-editor-interaction-remove', 'click', () => removeSelectedInteractionPoint(getKhetId()));
    const fields = [
        'scene-editor-interaction-label',
        'scene-editor-interaction-offset-x',
        'scene-editor-interaction-offset-y',
        'scene-editor-interaction-offset-z',
        'scene-editor-interaction-range',
        'scene-editor-interaction-trigger',
        'scene-editor-interaction-action-kind',
        'scene-editor-interaction-behavior-type',
        'scene-editor-interaction-door-motion',
        'scene-editor-interaction-autoclose',
        'scene-editor-interaction-light-ids',
        'scene-editor-interaction-light-group',
        'scene-editor-interaction-seat-height',
        'scene-editor-interaction-seat-facing',
        'scene-editor-interaction-tp-x',
        'scene-editor-interaction-tp-y',
        'scene-editor-interaction-tp-z',
        'scene-editor-interaction-tp-yaw',
        'scene-editor-interaction-title',
        'scene-editor-interaction-text',
        'scene-editor-interaction-emit-event',
        'scene-editor-interaction-emit-target',
        'scene-editor-interaction-emit-group',
        'scene-editor-interaction-emit-custom',
        'scene-editor-interaction-emit-intensity',
        'scene-editor-interaction-emit-intensity-num',
        'scene-editor-interaction-emit-color',
        'scene-editor-interaction-script-handler',
        'scene-editor-interaction-persist',
    ];
    for (const id of fields) {
        bind(id, 'change', () => {
            refreshInteractionFieldVisibility();
            applyInteractionInspector(getKhetId());
        });
    }
    bind('scene-editor-interaction-emit-intensity', 'input', () => {
        setValue('scene-editor-interaction-emit-intensity-num', readValue('scene-editor-interaction-emit-intensity', DEFAULT_LUMINOSITY));
    });
    bind('scene-editor-interaction-emit-intensity-num', 'input', () => {
        setValue('scene-editor-interaction-emit-intensity', readValue('scene-editor-interaction-emit-intensity-num', DEFAULT_LUMINOSITY));
    });
}

const behaviorNoop = () => {};
let behaviorHost = {
    selectedKhetId: null,
    applyingHistory: false,
    pushHistory: behaviorNoop,
    updateHistoryButtons: behaviorNoop,
};

export function configureBehaviorInspector(nextHost) {
    behaviorHost = nextHost;
}

export function writeBehaviorInspector(khetId) {
    const empty = document.getElementById('scene-editor-behavior-empty');
    const form = document.getElementById('scene-editor-behavior-form');
    if (!form) return;
    const show = Boolean(khetId);
    if (empty) empty.classList.toggle('hidden', show);
    form.classList.toggle('hidden', !show);
    form.style.display = show ? 'grid' : 'none';
    if (!show) return;
    import('../runtime/behaviors.js').then(({ behaviorRuntime }) => {
        const behavior = behaviorRuntime.get(khetId);
        const set = (id, value) => {
            const el = document.getElementById(id);
            if (el) el.value = value;
        };
        set('scene-editor-behavior-type', behavior.type);
        set('scene-editor-behavior-door-motion', behavior.doorMotion);
        set('scene-editor-behavior-autoclose', behavior.autoCloseMs);
        set('scene-editor-behavior-light-ids', behavior.lightIds.join(', '));
        set('scene-editor-behavior-light-group', behavior.lightGroup);
        set('scene-editor-behavior-seat-height', behavior.seatHeight);
        set('scene-editor-behavior-seat-facing', behavior.seatFacing);
        set('scene-editor-behavior-tp-x', behavior.targetPosition[0]);
        set('scene-editor-behavior-tp-y', behavior.targetPosition[1]);
        set('scene-editor-behavior-tp-z', behavior.targetPosition[2]);
        set('scene-editor-behavior-tp-yaw', behavior.targetRotation[1] * 180 / Math.PI);
        set('scene-editor-behavior-trigger', behavior.trigger);
        set('scene-editor-behavior-title', behavior.title);
        set('scene-editor-behavior-text', behavior.text);
        document.querySelectorAll('[data-behavior-fields]').forEach((section) => {
            section.style.display = section.dataset.behaviorFields === behavior.type ? 'grid' : 'none';
        });
    }).catch(() => {});
}

export async function applyBehaviorInspector() {
    if (!behaviorHost.selectedKhetId) return;
    const { behaviorRuntime, persistBehaviors } = await import('../runtime/behaviors.js');
    const before = behaviorRuntime.get(behaviorHost.selectedKhetId);
    const read = (id, fallback = '') => document.getElementById(id)?.value ?? fallback;
    const yawDeg = Number(read('scene-editor-behavior-tp-yaw', 0));
    const after = behaviorRuntime.setBehavior({
        khetId: behaviorHost.selectedKhetId,
        type: read('scene-editor-behavior-type', 'none'),
        doorMotion: read('scene-editor-behavior-door-motion', 'swing'),
        autoCloseMs: read('scene-editor-behavior-autoclose', 0),
        lightIds: read('scene-editor-behavior-light-ids', ''),
        lightGroup: read('scene-editor-behavior-light-group', ''),
        seatHeight: read('scene-editor-behavior-seat-height', 0.45),
        seatFacing: read('scene-editor-behavior-seat-facing', 0),
        targetPosition: [
            read('scene-editor-behavior-tp-x', 0),
            read('scene-editor-behavior-tp-y', 0),
            read('scene-editor-behavior-tp-z', 2),
        ],
        targetRotation: [0, (Number.isFinite(yawDeg) ? yawDeg : 0) * Math.PI / 180, 0],
        trigger: read('scene-editor-behavior-trigger', 'click'),
        title: read('scene-editor-behavior-title', ''),
        text: read('scene-editor-behavior-text', ''),
    });
    writeBehaviorInspector(behaviorHost.selectedKhetId);
    if (!behaviorHost.applyingHistory && after) {
        behaviorHost.pushHistory({ type: 'behavior', khetId: behaviorHost.selectedKhetId, before, after });
        behaviorHost.updateHistoryButtons();
    }
    await persistBehaviors();
    const { interactionRuntime, persistInteractions } = await import('../runtime/interactions.js');
    if (after) interactionRuntime.applyBehaviorBridge(after);
    await persistInteractions();
}

export function bindBehaviorInspector() {
    const ids = [
        'scene-editor-behavior-type',
        'scene-editor-behavior-door-motion',
        'scene-editor-behavior-autoclose',
        'scene-editor-behavior-light-ids',
        'scene-editor-behavior-light-group',
        'scene-editor-behavior-seat-height',
        'scene-editor-behavior-seat-facing',
        'scene-editor-behavior-tp-x',
        'scene-editor-behavior-tp-y',
        'scene-editor-behavior-tp-z',
        'scene-editor-behavior-tp-yaw',
        'scene-editor-behavior-trigger',
        'scene-editor-behavior-title',
        'scene-editor-behavior-text',
    ];
    for (const id of ids) {
        const el = document.getElementById(id);
        if (!el || el.dataset.bound === '1') continue;
        el.dataset.bound = '1';
        el.addEventListener('change', () => { applyBehaviorInspector(); });
    }
}
