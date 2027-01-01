import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../ui/dialogs.js', () => ({
    showConfirmDialog: vi.fn(async () => true),
}));
vi.mock('../runtime/nodeState.js', () => ({
    nodeSettings: { canInteract: true, nodeType: 0, canBuild: true },
}));
vi.mock('../runtime/sceneContext.js', () => ({
    sceneObjects: [],
    viewerState: { sceneEditorActive: true, camera: null, canvas: null, scene: { add() {} }, playerRig: null },
}));
vi.mock('../avatars/avatar.js', () => ({
    avatarState: { avatarMesh: null },
}));
vi.mock('../runtime/behaviors.js', () => ({
    behaviorRuntime: {
        replaceAll: vi.fn(),
        setBehavior: vi.fn(),
        trigger: vi.fn(async () => true),
        get: vi.fn(() => ({ type: 'none', lightIds: [] })),
    },
}));
vi.mock('../ui/actionHints.js', () => ({ showActionToast: vi.fn() }));
vi.mock('../interactions/emitRuntime.js', () => ({
    interactionEmitRuntime: {
        executeEmit: vi.fn(async () => ({ ok: true })),
        reset: vi.fn(),
        applyStates: vi.fn(),
    },
}));
vi.mock('../interactions/persist.js', () => ({
    persistInteractionPointsForNode: vi.fn(async (list) => list),
    loadInteractionPointsForNode: vi.fn(async () => []),
}));
vi.mock('../khet/controller.js', () => ({
    khetController: { khets: {} },
}));
vi.mock('../runtime/worldLights.js', () => ({
    worldLightRuntime: { definitions: () => [] },
}));

import { interactionRuntime } from '../runtime/interactions.js';
import { applyInteractionInspector, luminosityPayloadFromForm } from './interactionInspector.js';

function createClassList() {
    const classes = new Set();
    return {
        add(...names) { names.forEach((name) => classes.add(name)); },
        remove(...names) { names.forEach((name) => classes.delete(name)); },
        contains(name) { return classes.has(name); },
        toggle(name, force) {
            const on = force === undefined ? !classes.has(name) : Boolean(force);
            if (on) classes.add(name);
            else classes.delete(name);
            return on;
        },
    };
}

function createElement(id = '') {
    const element = {
        id,
        value: '',
        checked: false,
        textContent: '',
        style: {},
        dataset: {},
        children: [],
        options: [],
        classList: createClassList(),
        appendChild(child) {
            this.children.push(child);
            if (child.value != null) this.options.push(child);
            return child;
        },
        replaceChildren() {
            this.children = [];
            this.options = [];
        },
        addEventListener() {},
        querySelectorAll() { return []; },
        closest() { return null; },
    };
    return element;
}

const FIELD_IDS = [
    'scene-editor-interactions',
    'scene-editor-interaction-empty',
    'scene-editor-interaction-body',
    'scene-editor-interaction-list',
    'scene-editor-interaction-form',
    'scene-editor-interaction-id',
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
    'scene-editor-interaction-emit-custom',
    'scene-editor-interaction-emit-target',
    'scene-editor-interaction-emit-group',
    'scene-editor-interaction-emit-intensity',
    'scene-editor-interaction-emit-intensity-num',
    'scene-editor-interaction-emit-color',
    'scene-editor-interaction-script-handler',
    'scene-editor-interaction-persist',
];

function installDom() {
    const nodes = Object.fromEntries(FIELD_IDS.map((id) => [id, createElement(id)]));
    globalThis.document = {
        getElementById: (id) => nodes[id] || null,
        querySelector: () => null,
        querySelectorAll: () => [],
        createElement: (tag) => createElement(tag),
    };
    return nodes;
}

describe('interaction inspector payload preservation', () => {
    let nodes;

    beforeEach(() => {
        nodes = installDom();
        interactionRuntime.replaceAll([]);
    });

    afterEach(async () => {
        await vi.waitFor(() => {
            expect(nodes['scene-editor-interaction-emit-target']).toBeTruthy();
        });
    });

    it('keeps existing luminosity payload fields when the form rebuilds intensity and color', () => {
        expect(luminosityPayloadFromForm({
            intensity: 1.8,
            color: '#ffd9a0',
            existingPayload: {
                intensity: 1.2,
                color: '#ffffff',
                lightIds: ['sconce-1', 'sconce-2'],
                linkLight: true,
            },
        })).toEqual({
            intensity: 1.8,
            color: '#ffd9a0',
            lightIds: ['sconce-1', 'sconce-2'],
            linkLight: true,
        });
    });

    it('preserves lightIds and linkLight when persistState is toggled on an edited interaction', async () => {
        interactionRuntime.replaceAll([{
            id: 'ip-switch',
            khetId: 'switch-1',
            label: 'Wall switch',
            localOffset: [0, 1, 0.45],
            range: 2,
            trigger: 'use',
            persistState: false,
            action: {
                kind: 'emit',
                event: 'toggle_emissive',
                targetKhetId: 'lamp-1',
                payload: {
                    intensity: 1.6,
                    color: '#ffd9a0',
                    lightIds: ['sconce-1'],
                    linkLight: true,
                },
            },
        }]);

        nodes['scene-editor-interaction-id'].value = 'ip-switch';
        nodes['scene-editor-interaction-label'].value = 'Wall switch';
        nodes['scene-editor-interaction-offset-x'].value = '0';
        nodes['scene-editor-interaction-offset-y'].value = '1';
        nodes['scene-editor-interaction-offset-z'].value = '0.45';
        nodes['scene-editor-interaction-range'].value = '2';
        nodes['scene-editor-interaction-trigger'].value = 'use';
        nodes['scene-editor-interaction-action-kind'].value = 'emit';
        nodes['scene-editor-interaction-emit-event'].value = 'toggle_emissive';
        nodes['scene-editor-interaction-emit-target'].value = 'lamp-1';
        nodes['scene-editor-interaction-emit-intensity'].value = '1.6';
        nodes['scene-editor-interaction-emit-intensity-num'].value = '1.6';
        nodes['scene-editor-interaction-emit-color'].value = '#ffd9a0';
        nodes['scene-editor-interaction-persist'].checked = true;

        const next = await applyInteractionInspector('switch-1');
        expect(next.persistState).toBe(true);
        expect(next.action.payload.lightIds).toEqual(['sconce-1']);
        expect(next.action.payload.linkLight).toBe(true);
        expect(next.action.payload.intensity).toBe(1.6);
        expect(interactionRuntime.get('ip-switch').action.payload.lightIds).toEqual(['sconce-1']);
        expect(interactionRuntime.get('ip-switch').action.payload.linkLight).toBe(true);
        await vi.waitFor(() => {
            expect(nodes['scene-editor-interaction-persist'].checked).toBe(true);
        });
    });
});
