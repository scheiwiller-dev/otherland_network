/**
 * Undo/redo application for 3D editor commands.
 * Transform, material, spawn, screen, portal, light, and atmosphere edits restore
 * through the live runtimes; portal history always saves with commitPortals().
 */
import { viewerState } from '../runtime/sceneContext.js';
import { worldController } from '../runtime/worldLoader.js';
import { khetController } from '../khet/controller.js';
import { editorHistory } from './history.js';
import { writePortalInspector } from './portalInspector.js';
import { persistEditorAtmosphere } from './screenLightInspector.js';
import { writeEnvironmentForm, EDITOR_ENV_IDS } from '../ui/environmentControls.js';
import { portalRuntime } from '../runtime/portals.js';
import { screenRuntime } from '../runtime/screens.js';
import { worldLightRuntime } from '../runtime/worldLights.js';
import {
    applyMaterialConfig,
} from '../materials/applyMaterial.js';
import {
    defaultMaterialConfig,
} from '../materials/materialConfig.js';
import { assignMaterialToKhet } from '../materials/persistMaterial.js';
import { writeMaterialHud } from './materialInspector.js';

const noop = () => {};
let host = {
    selectedKhetId: null,
    applyingHistory: false,
    setApplyingHistory: noop,
    applyPoseToKhet: noop,
    persistMaterialEdit: async () => {},
    findMeshByKhetId: () => null,
    selectScreen: noop,
    selectLight: noop,
    clearSelection: noop,
    refreshEditorChrome: noop,
    refreshLoadedWorld: async () => {},
};

export function configureHistoryApply(nextHost) {
    host = nextHost;
}

export function updateHistoryButtons() {
    const undoBtn = document.getElementById('scene-editor-undo');
    const redoBtn = document.getElementById('scene-editor-redo');
    if (undoBtn) undoBtn.disabled = !editorHistory.canUndo();
    if (redoBtn) redoBtn.disabled = !editorHistory.canRedo();
}

async function applyMaterialCommand(khetId, snapshot) {
    const mesh = host.findMeshByKhetId(khetId);
    const khet = khetController.getKhet(khetId);
    if (!mesh || !khet || !snapshot) return;
    assignMaterialToKhet(khet, snapshot.config, snapshot.albedo);
    await applyMaterialConfig(mesh, snapshot.config || defaultMaterialConfig(), {
        albedoBytes: snapshot.albedo,
        originalSize: khet.originalSize,
        scale: [mesh.scale.x, mesh.scale.y, mesh.scale.z],
    });
    if (host.selectedKhetId === khetId) writeMaterialHud(snapshot.config, snapshot.albedo);
    await host.persistMaterialEdit(khet);
}

export async function applyHistoryCommand(command, direction) {
    if (!command) return;
    if (command.type === 'group') {
        const steps = direction === 'undo' ? [...command.commands].reverse() : command.commands;
        for (const step of steps) await applyHistoryCommand(step, direction);
        return;
    }
    if (command.type === 'transform') {
        host.applyPoseToKhet(command.khetId, direction === 'undo' ? command.before : command.after);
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
        await host.refreshLoadedWorld();
        return;
    }
    const side = direction === 'undo' ? 'before' : 'after';
    if (command.type === 'screen-transform' || command.type === 'screen-props') {
        const pose = command[side];
        screenRuntime.manager?.updateScreen(command.screenId, pose);
        const screen = screenRuntime.manager?.getScreen(command.screenId);
        if (screen) host.selectScreen(screen.group);
        await screenRuntime.persist();
        return;
    }
    if (command.type === 'screen-add') {
        if (direction === 'undo') {
            screenRuntime.manager?.removeScreen(command.screen.id);
            host.clearSelection();
        } else {
            const screen = screenRuntime.manager?.addScreen(command.screen);
            if (screen) host.selectScreen(screen.group);
        }
        await screenRuntime.persist();
        host.refreshEditorChrome();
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
    if (command.type === 'atmosphere') {
        const env = direction === 'undo' ? command.before : command.after;
        await persistEditorAtmosphere(env);
        writeEnvironmentForm(EDITOR_ENV_IDS, env);
        return;
    }
    if (command.type === 'light-add') {
        if (direction === 'undo') {
            worldLightRuntime.manager?.removeLight(command.light.lightId);
            host.clearSelection();
        } else {
            const light = worldLightRuntime.manager?.addLight(command.light);
            if (light?.group) host.selectLight(light.group);
        }
        await worldLightRuntime.persist();
        host.refreshEditorChrome();
        return;
    }
    if (command.type === 'light-update' || command.type === 'light-transform') {
        const light = worldLightRuntime.manager?.updateLight(command.lightId, direction === 'undo' ? command.before : command.after);
        if (light?.group) host.selectLight(light.group);
        await worldLightRuntime.persist();
        return;
    }
    if (command.type === 'light-delete') {
        if (direction === 'undo') {
            const light = worldLightRuntime.manager?.addLight(command.light);
            if (light?.group) host.selectLight(light.group);
        } else {
            worldLightRuntime.manager?.removeLight(command.light.lightId);
            host.clearSelection();
        }
        await worldLightRuntime.persist();
        host.refreshEditorChrome();
        return;
    }
    if (command.type === 'screen-delete') {
        if (direction === 'undo') {
            const screen = screenRuntime.manager?.addScreen(command.screen);
            if (screen) host.selectScreen(screen.group);
        } else {
            screenRuntime.manager?.removeScreen(command.screen.id);
            host.clearSelection();
        }
        await screenRuntime.persist();
        host.refreshEditorChrome();
    }
}

export async function undoEdit() {
    const command = editorHistory.undo();
    if (!command) {
        updateHistoryButtons();
        return;
    }
    host.setApplyingHistory(true);
    await applyHistoryCommand(command, 'undo');
    host.setApplyingHistory(false);
    updateHistoryButtons();
}

export async function redoEdit() {
    const command = editorHistory.redo();
    if (!command) {
        updateHistoryButtons();
        return;
    }
    host.setApplyingHistory(true);
    await applyHistoryCommand(command, 'redo');
    host.setApplyingHistory(false);
    updateHistoryButtons();
}
