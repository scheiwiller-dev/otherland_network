import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

const harness = vi.hoisted(() => ({
    khets: {},
    lights: [],
    points: new Map(),
    khetSerial: 0,
    pointSerial: 0,
}));

vi.mock('../../runtime/nodeState.js', () => ({
    nodeSettings: {
        nodeType: 0,
        canBuild: true,
        canInteract: true,
        localKhets: {},
        saveLocalKhets: vi.fn(),
    },
}));

vi.mock('../../khet/controller.js', () => ({
    khetController: {
        khets: harness.khets,
        loadAllKhets: vi.fn(async () => Object.values(harness.khets)),
        removeEntry: vi.fn(async (khetId) => {
            delete harness.khets[khetId];
        }),
    },
}));

vi.mock('./export.js', () => ({
    getStarterGlb: vi.fn(async (id) => ({ id, name: id, bytes: new Uint8Array([1]), colliderMode: 'box' })),
}));

vi.mock('../../ui/libraryPlace.js', () => ({
    placeStarterResource: vi.fn(async (starterId, { pose, label, folderId } = {}) => {
        harness.khetSerial += 1;
        const khet = {
            khetId: `khet-${harness.khetSerial}`,
            khetType: 'SceneObject',
            starterId,
            label,
            folderId,
            name: label,
            position: [...(pose?.position || [0, 0, 0])],
            rotation: [...(pose?.rotation || [0, 0, 0])],
            scale: [...(pose?.scale || [1, 1, 1])],
            gltfData: new Uint8Array([1, 2, 3]),
            hash: `hash-${harness.khetSerial}`,
            interactionPoints: [],
        };
        harness.khets[khet.khetId] = khet;
        return khet;
    }),
}));

vi.mock('../../ui/dialogs.js', () => ({
    showPickerDialog: vi.fn(async () => 'add'),
}));

vi.mock('../../editor/outlinerPersist.js', () => ({
    currentOutlinerFolders: () => [],
    persistOutlinerWorld: vi.fn(async () => ({ ok: true })),
    setCachedOutlinerFolders: vi.fn(),
}));

vi.mock('../../runtime/worldLights.js', () => ({
    worldLightRuntime: {
        ensure() {},
        persist: vi.fn(async () => ({ ok: true })),
        definitions: () => harness.lights.map((light) => ({ ...light })),
        manager: {
            addLight(item) {
                harness.lights.push({ ...item });
                return { ...item };
            },
            removeLight(lightId) {
                const index = harness.lights.findIndex((light) => light.lightId === lightId);
                if (index >= 0) harness.lights.splice(index, 1);
            },
            updateLight: vi.fn(),
        },
    },
}));

vi.mock('../../runtime/interactions.js', () => ({
    persistInteractions: vi.fn(async () => ({ ok: true })),
    interactionRuntime: {
        addPoint(khetId, extras = {}) {
            harness.pointSerial += 1;
            const point = {
                id: extras.id || `ip-${harness.pointSerial}`,
                khetId,
                ...extras,
            };
            harness.points.set(point.id, point);
            return { ...point };
        },
        setPoint(input) {
            if (!input?.id) return null;
            harness.points.set(input.id, { ...input });
            return { ...input };
        },
        removePoint(id) {
            return harness.points.delete(id);
        },
        definitions() {
            return [...harness.points.values()].map((point) => ({ ...point, action: { ...(point.action || {}) } }));
        },
        listForKhet(khetId) {
            return [...harness.points.values()].filter((point) => point.khetId === khetId);
        },
    },
}));

vi.mock('../../nodes/nodeManager.js', () => ({
    getUserNodeActor: vi.fn(async () => null),
}));

vi.mock('../../storage/idbCache.js', () => ({
    saveToCache: vi.fn(async () => {}),
}));

vi.mock('../../khet/placeLocal.js', () => ({
    saveTreehouseKhet: vi.fn(async (khet) => {
        harness.khets[khet.khetId] = khet;
        return khet;
    }),
}));

vi.mock('../../khet/upload.js', () => ({
    uploadKhet: vi.fn(async () => {}),
}));

vi.mock('../../runtime/sceneContext.js', () => ({
    sceneObjects: [],
    viewerState: { world: null, scene: null },
}));

vi.mock('../../network/peermesh.js', () => ({
    online: { send: vi.fn() },
}));

vi.mock('../../runtime/behaviors.js', () => ({
    behaviorRuntime: {
        behaviors: new Map(),
        states: new Map(),
        applyVisual: vi.fn(),
    },
}));

import { nodeSettings } from '../../runtime/nodeState.js';
import { persistInteractions } from '../../runtime/interactions.js';
import { ROOM_TEMPLATE_IDS, getRoomTemplate } from './roomTemplates.js';
import {
    associateSpawnedRoomLights,
    removeSpawnedKhets,
    resolveSpawnedInteractionBindings,
    restoreSpawnedKhets,
    snapshotSpawnedKhets,
    spawnRoomTemplate,
} from './spawnRoom.js';
import { persistInteractionPointsForNode, loadInteractionPointsForNode } from '../../interactions/persist.js';
import { interactionEmitRuntime } from '../../interactions/emitRuntime.js';
import { sceneObjects } from '../../runtime/sceneContext.js';

const { khets, lights, points } = harness;

function resetWorld() {
    for (const key of Object.keys(khets)) delete khets[key];
    lights.length = 0;
    points.clear();
    harness.khetSerial = 0;
    harness.pointSerial = 0;
    nodeSettings.nodeType = 0;
    nodeSettings.localKhets = {};
    nodeSettings.canBuild = true;
    persistInteractions.mockClear();
    sceneObjects.length = 0;
    interactionEmitRuntime.reset();
}

function lampMesh(khetId) {
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 2.4, 0.3),
        new THREE.MeshStandardMaterial({ emissive: 0x000000, emissiveIntensity: 0 }),
    );
    const root = new THREE.Group();
    root.userData.khetId = khetId;
    root.add(mesh);
    sceneObjects.push(root);
    return root;
}

describe('prefabricated room interaction spawning', () => {
    beforeEach(() => {
        resetWorld();
    });

    it('spawns interaction points for every prefabricated room template', async () => {
        for (const id of ROOM_TEMPLATE_IDS) {
            resetWorld();
            const result = await spawnRoomTemplate(id, { skipConfirm: true, origin: [0, 0, 0] });
            expect(result.ok, id).toBe(true);
            expect(result.interactions.length, id).toBeGreaterThan(0);
            const labels = result.khets.map((khet) => khet.label);
            expect(labels.some((label) => /Light Switch/.test(label)), id).toBe(true);
            const emit = result.interactions.find((point) => point.action?.kind === 'emit');
            expect(emit, id).toBeTruthy();
            expect(emit.action.event).toBe('toggle_emissive');
            expect(emit.action.targetKhetId).toBeTruthy();
            expect(result.khets.some((khet) => khet.khetId === emit.action.targetKhetId), id).toBe(true);
            expect(result.interactions.some((point) => point.label === 'Sit down' || point.label === 'Read note' || point.label === 'Open door')).toBe(true);
            expect(persistInteractions).toHaveBeenCalled();
        }
    });

    it('resolves each spawned room switch to that instance lamp only', async () => {
        const first = await spawnRoomTemplate('cozy-room', { skipConfirm: true, origin: [0, 0, 0] });
        const second = await spawnRoomTemplate('cozy-room', { skipConfirm: true, origin: [20, 0, 0] });
        expect(first.ok && second.ok).toBe(true);

        const firstSwitch = first.interactions.find((point) => point.action?.kind === 'emit');
        const secondSwitch = second.interactions.find((point) => point.action?.kind === 'emit');
        const firstLamp = first.khets.find((khet) => khet.label === 'Floor Lamp');
        const secondLamp = second.khets.find((khet) => khet.label === 'Floor Lamp');

        expect(firstSwitch.action.targetKhetId).toBe(firstLamp.khetId);
        expect(secondSwitch.action.targetKhetId).toBe(secondLamp.khetId);
        expect(firstSwitch.action.targetKhetId).not.toBe(secondLamp.khetId);
        expect(secondSwitch.action.targetKhetId).not.toBe(firstLamp.khetId);
        expect(firstLamp.khetId).not.toBe(secondLamp.khetId);

        const firstResolved = resolveSpawnedInteractionBindings(getRoomTemplate('cozy-room'), first.khets);
        const secondResolved = resolveSpawnedInteractionBindings(getRoomTemplate('cozy-room'), second.khets);
        expect(firstResolved.find((entry) => entry.point.action.kind === 'emit').targetKhetId).toBe(firstLamp.khetId);
        expect(secondResolved.find((entry) => entry.point.action.kind === 'emit').targetKhetId).toBe(secondLamp.khetId);
    });

    it('removes and restores room interaction points with undo and redo', async () => {
        const spawned = await spawnRoomTemplate('cozy-room', { skipConfirm: true });
        const snapshots = snapshotSpawnedKhets(spawned.khets);
        const spawnedIds = spawned.khets.map((khet) => khet.khetId);
        expect(points.size).toBe(spawned.interactions.length);
        expect(snapshots.every((snapshot) => Array.isArray(snapshot.interactionPoints))).toBe(true);
        expect(snapshots.some((snapshot) => snapshot.interactionPoints.length > 0)).toBe(true);

        await removeSpawnedKhets(spawnedIds);
        expect(spawnedIds.every((id) => !khets[id])).toBe(true);
        expect([...points.values()].some((point) => spawnedIds.includes(point.khetId))).toBe(false);

        await restoreSpawnedKhets(snapshots);
        expect(spawnedIds.every((id) => khets[id])).toBe(true);
        const restored = [...points.values()].filter((point) => spawnedIds.includes(point.khetId));
        expect(restored.length).toBe(spawned.interactions.length);
        const restoredEmit = restored.find((point) => point.action?.kind === 'emit');
        const restoredLamp = spawned.khets.find((khet) => khet.label === 'Floor Lamp');
        expect(restoredEmit.action.targetKhetId).toBe(restoredLamp.khetId);
    });

    it('triggers a spawned wall switch to toggle_emissive on its own lamp', async () => {
        const spawned = await spawnRoomTemplate('cozy-room', { skipConfirm: true });
        const lamp = spawned.khets.find((khet) => khet.label === 'Floor Lamp');
        const wallSwitch = spawned.interactions.find((point) => point.action?.kind === 'emit');
        expect(wallSwitch.khetId).toBe(spawned.khets.find((khet) => khet.label === 'Wall Light Switch').khetId);
        const mesh = lampMesh(lamp.khetId);
        harness.khets[lamp.khetId] = lamp;

        const result = await interactionEmitRuntime.executeEmit(wallSwitch.action, {
            sourceKhetId: wallSwitch.khetId,
        });
        expect(result.ok).toBe(true);
        expect(result.targets).toEqual([lamp.khetId]);
        expect(mesh.children[0].material.emissiveIntensity).toBeGreaterThan(0);
        expect(interactionEmitRuntime.stateFor(lamp.khetId).luminosityOn).toBe(true);
    });

    it('associates spawned room lights with nearby fixtures', async () => {
        const spawned = await spawnRoomTemplate('cozy-room', { skipConfirm: true });
        const lamp = spawned.khets.find((khet) => khet.label === 'Floor Lamp');
        expect(lamp.linkedLightIds.length).toBeGreaterThan(0);
        const emit = spawned.interactions.find((point) => point.action?.kind === 'emit');
        expect(emit.action.payload.lightIds).toEqual(lamp.linkedLightIds);
        associateSpawnedRoomLights(spawned.khets, spawned.lights);
        expect(lamp.linkedLightIds.length).toBeGreaterThan(0);
    });

    it('persists spawned room interaction points in TreeHouse and user_node stores', async () => {
        const spawned = await spawnRoomTemplate('gallery-hall', { skipConfirm: true });
        const storageData = {};
        const storage = {
            getItem: (key) => (key in storageData ? storageData[key] : null),
            setItem: (key, value) => { storageData[key] = String(value); },
        };
        const treehouse = await persistInteractionPointsForNode(spawned.interactions, {
            nodeType: 0,
            storage,
        });
        expect(treehouse.ok).toBe(true);
        const loadedTreehouse = await loadInteractionPointsForNode({ nodeType: 0, storage });
        expect(loadedTreehouse.some((point) => point.action?.kind === 'emit' && point.action.event === 'toggle_emissive')).toBe(true);

        const actor = {
            setInteractionPoints: vi.fn(async (list) => ({ ok: list.length })),
            setObjectBehaviors: vi.fn(async () => ({ ok: true })),
            getInteractionPoints: vi.fn(async () => actor.setInteractionPoints.mock.calls[0][0]),
            getObjectBehaviors: vi.fn(async () => []),
        };
        const node = await persistInteractionPointsForNode(spawned.interactions, {
            nodeType: 2,
            canBuild: true,
            getActor: async () => actor,
        });
        expect(node.ok).toBe(true);
        expect(actor.setInteractionPoints).toHaveBeenCalled();
        const loadedNode = await loadInteractionPointsForNode({
            nodeType: 2,
            getActor: async () => actor,
        });
        const emit = loadedNode.find((point) => point.action?.kind === 'emit');
        expect(emit.action.targetKhetId).toBe(
            spawned.interactions.find((point) => point.action?.kind === 'emit').action.targetKhetId,
        );
    });
});
