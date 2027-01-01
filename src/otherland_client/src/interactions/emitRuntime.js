/**
 * Object-to-Object emit runtime: resolve targets, run built-in actions,
 * publish onto the event bus, and keep a tiny state snapshot for PeerJS.
 */
import { sceneObjects, viewerState } from '../runtime/sceneContext.js';
import { nodeSettings } from '../runtime/nodeState.js';
import { createLogger } from '../utils/logger.js';
import {
    createEventId,
    interactionEventBus,
} from './eventBus.js';
import {
    clampLuminosity,
    DEFAULT_EMISSIVE_COLOR,
    DEFAULT_LUMINOSITY,
    isBuiltinEmitEvent,
    normalizeEmissiveColor,
} from './emitEvents.js';
import { resolveEmitTargets } from './targets.js';
import {
    applyDoorOpenToObject,
    applyEmissiveToObject,
    applyVisibilityToObject,
    applyWorldLightEnabled,
    associatedLightIds,
    defaultObjectState,
    modifiedLightIds,
    nextToggleState,
    rememberLightOriginal,
    restoreModifiedLights,
} from './targetActions.js';

const log = createLogger('interactions/emitRuntime');

function findKhetMesh(khetId) {
    return sceneObjects.find((obj) => obj?.userData?.khetId === khetId) || null;
}

function payloadOf(actionOrEvent) {
    const payload = actionOrEvent?.payload;
    return payload && typeof payload === 'object' ? payload : {};
}

class InteractionEmitRuntime {
    constructor() {
        this.states = new Map();
        this.bus = interactionEventBus;
        this.broadcast = true;
        this.modifiedLightIds = new Set();
    }

    stateFor(khetId) {
        if (!this.states.has(khetId)) this.states.set(khetId, defaultObjectState());
        return this.states.get(khetId);
    }

    snapshotStates() {
        return [...this.states.entries()].map(([khetId, state]) => ({ khetId, ...state }));
    }

    reset() {
        this.states.clear();
        this.modifiedLightIds.clear();
        this.bus.reset({ keepListeners: true });
    }

    affectedKhetIds() {
        const ids = new Set(this.states.keys());
        for (const obj of sceneObjects) {
            const khetId = obj?.userData?.khetId;
            if (!khetId) continue;
            if (
                obj.userData.interactionEmissiveOriginal
                || obj.userData.interactionVisibleOriginal != null
                || obj.userData.interactionDoorClosed
                || obj.userData.behaviorClosed
                || obj.userData.interactionHidden === true
            ) {
                ids.add(khetId);
            }
        }
        return [...ids];
    }

    async restoreAuthoredDefaults() {
        const context = await this.worldContext();
        const ids = this.affectedKhetIds();
        for (const khetId of ids) {
            await this.applyAuthoredDefault(khetId, context);
        }
        await this.restoreModifiedWorldLights();
        restoreModifiedLights();
        this.reset();
        return ids;
    }

    recordedLightIds() {
        const ids = new Set(this.modifiedLightIds);
        for (const state of this.states.values()) {
            for (const id of state?.lightIds || []) {
                if (id) ids.add(id);
            }
        }
        for (const id of modifiedLightIds()) ids.add(id);
        return [...ids];
    }

    async restoreModifiedWorldLights() {
        const ids = this.recordedLightIds();
        if (!ids.length) return ids;
        try {
            const { worldLightRuntime } = await import('../runtime/worldLights.js');
            worldLightRuntime.ensure();
            for (const lightId of ids) {
                worldLightRuntime.manager?.updateLight(lightId, { enabled: true });
                const entry = worldLightRuntime.manager?.getLight?.(lightId);
                if (entry?.light) applyWorldLightEnabled(entry.light, true);
            }
        } catch (error) {
            log.debug('Light restore skipped', error);
        }
        return ids;
    }

    async applyAuthoredDefault(khetId, context = {}) {
        const defaults = defaultObjectState();
        const mesh = findKhetMesh(khetId);
        const khet = context.khets?.[khetId] || {};
        if (mesh) {
            applyEmissiveToObject(mesh, {
                on: false,
                intensity: 0,
                color: defaults.color,
                sceneRoots: sceneObjects,
            });
            applyVisibilityToObject(mesh, defaults.visible !== false, { world: viewerState.world });
            await this.applyDoor(khetId, mesh, false);
        }
        const recorded = this.states.get(khetId)?.lightIds || [];
        await this.toggleAssociatedLights(
            mesh,
            khet,
            context.lights || [],
            defaults.lightOn !== false,
            recorded.length ? { lightIds: recorded } : {},
            khetId,
        );
        return defaults;
    }

    async worldContext() {
        let khets = {};
        let folders = [];
        let lights = [];
        try {
            const { khetController } = await import('../khet/controller.js');
            khets = khetController.khets || {};
        } catch { /* tests may omit the controller */ }
        try {
            const { currentOutlinerFolders } = await import('../editor/outlinerPersist.js');
            folders = currentOutlinerFolders() || [];
        } catch { /* folders are optional */ }
        try {
            const { worldLightRuntime } = await import('../runtime/worldLights.js');
            lights = worldLightRuntime.definitions();
        } catch { /* lights are optional */ }
        return { khets, folders, lights };
    }

    async applyBuiltin(eventName, khetId, payload, { lights = [], khets = {} } = {}) {
        const mesh = findKhetMesh(khetId);
        const state = this.stateFor(khetId);
        const khet = khets[khetId] || {};
        if (eventName === 'toggle_emissive' || eventName === 'set_luminosity') {
            const intensity = clampLuminosity(payload.intensity ?? state.intensity ?? DEFAULT_LUMINOSITY);
            const color = normalizeEmissiveColor(payload.color || state.color || DEFAULT_EMISSIVE_COLOR);
            let on;
            if (eventName === 'set_luminosity') {
                on = payload.on != null ? Boolean(payload.on) : intensity > 0;
            } else {
                on = nextToggleState(state, 'luminosityOn', payload.on);
            }
            if (mesh) {
                applyEmissiveToObject(mesh, {
                    on,
                    intensity: on ? intensity : 0,
                    color,
                    sceneRoots: sceneObjects,
                });
            }
            state.luminosityOn = on;
            state.intensity = intensity;
            state.color = color;
            if (payload.linkLight !== false) {
                const touched = await this.toggleAssociatedLights(mesh, khet, lights, on, payload);
                state.lightOn = on;
                state.lightIds = touched;
            }
            this.states.set(khetId, state);
            return state;
        }
        if (eventName === 'toggle_visible') {
            const visible = nextToggleState(
                { visible: state.visible !== false },
                'visible',
                payload.visible ?? payload.on,
            );
            if (mesh) applyVisibilityToObject(mesh, visible, { world: viewerState.world });
            state.visible = visible;
            this.states.set(khetId, state);
            return state;
        }
        if (eventName === 'toggle_door') {
            const open = nextToggleState(state, 'doorOpen', payload.open ?? payload.on);
            await this.applyDoor(khetId, mesh, open);
            state.doorOpen = open;
            this.states.set(khetId, state);
            return state;
        }
        if (eventName === 'toggle_light') {
            const on = nextToggleState(state, 'lightOn', payload.on);
            const touched = await this.toggleAssociatedLights(mesh, khet, lights, on, payload, khetId);
            state.lightOn = on;
            state.lightIds = touched;
            this.states.set(khetId, state);
            return state;
        }
        return state;
    }

    async applyDoor(khetId, mesh, open) {
        try {
            const { behaviorRuntime } = await import('../runtime/behaviors.js');
            const behavior = behaviorRuntime.behaviors?.get(khetId);
            if (behavior?.type === 'door') {
                const current = behaviorRuntime.states.get(khetId) || { open: false, on: true };
                current.open = Boolean(open);
                behaviorRuntime.states.set(khetId, current);
                behaviorRuntime.applyVisual(khetId);
                return;
            }
        } catch { /* fall through to local door pose */ }
        if (mesh) {
            applyDoorOpenToObject(mesh, open, {
                doorMotion: mesh.userData?.doorMotion || 'swing',
                world: viewerState.world,
            });
        }
    }

    async toggleAssociatedLights(mesh, khet, lights, on, payload = {}, fallbackLightId = '') {
        try {
            const { worldLightRuntime } = await import('../runtime/worldLights.js');
            worldLightRuntime.ensure();
            const ids = new Set(associatedLightIds(mesh, khet, lights));
            if (payload.lightIds) {
                for (const id of Array.isArray(payload.lightIds) ? payload.lightIds : String(payload.lightIds).split(',')) {
                    if (String(id).trim()) ids.add(String(id).trim());
                }
            }
            if (fallbackLightId && lights.some((light) => light.lightId === fallbackLightId)) {
                ids.add(fallbackLightId);
            }
            const group = payload.lightGroup || '';
            const touched = [];
            for (const light of worldLightRuntime.definitions()) {
                const matchGroup = group && light.group === group;
                if (!ids.has(light.lightId) && !matchGroup) continue;
                this.applyWorldLightToggle(worldLightRuntime, light.lightId, on);
                touched.push(light.lightId);
            }
            return touched;
        } catch (error) {
            log.debug('Light toggle skipped', error);
            return [];
        }
    }

    applyWorldLightToggle(worldLightRuntime, lightId, on) {
        if (!lightId) return;
        const entry = worldLightRuntime.manager?.getLight?.(lightId);
        if (entry?.light) {
            rememberLightOriginal(entry.light);
            if (!entry.light.userData) entry.light.userData = {};
            if (!entry.light.userData.lightId) entry.light.userData.lightId = lightId;
        }
        worldLightRuntime.manager?.updateLight(lightId, { enabled: Boolean(on) });
        if (entry?.light) applyWorldLightEnabled(entry.light, on);
        this.modifiedLightIds.add(lightId);
    }

    async applyLightIds(lightIds, on) {
        try {
            const { worldLightRuntime } = await import('../runtime/worldLights.js');
            worldLightRuntime.ensure();
            for (const lightId of lightIds) {
                this.applyWorldLightToggle(worldLightRuntime, lightId, on);
            }
        } catch { /* ignore */ }
    }

    dispatchBus(event) {
        return this.bus.emit(event);
    }

    async executeEmit(action, {
        sourceKhetId = '',
        fromRemote = false,
        hopDepth = 0,
        eventId = '',
        persistState = false,
        canInteract = nodeSettings.canInteract,
    } = {}) {
        if (!fromRemote && canInteract === false) {
            return { ok: false, reason: 'canInteract' };
        }
        const eventName = String(action?.event || '');
        const payload = payloadOf(action);
        const context = await this.worldContext();
        const resolved = resolveEmitTargets({
            targetKhetId: action?.targetKhetId,
            targetGroup: action?.targetGroup,
            ...context,
        });
        const id = eventId || createEventId();
        const targets = resolved.khetIds.length ? resolved.khetIds : (action?.targetKhetId ? [action.targetKhetId] : []);

        if (isBuiltinEmitEvent(eventName)) {
            for (const khetId of targets) {
                await this.applyBuiltin(eventName, khetId, payload, context);
            }
            if (eventName === 'toggle_light') {
                const lightTargets = resolved.lightIds.filter((id) => !targets.includes(id));
                if (lightTargets.length) {
                    const first = lightTargets[0];
                    const currentOn = this.stateFor(first).lightOn !== false;
                    const on = nextToggleState({ lightOn: currentOn }, 'lightOn', payload.on);
                    await this.applyLightIds(lightTargets, on);
                    for (const lightId of lightTargets) {
                        const state = this.stateFor(lightId);
                        state.lightOn = on;
                        state.lightIds = [lightId];
                        this.states.set(lightId, state);
                    }
                } else if (!targets.length && action?.targetGroup) {
                    const groupLights = context.lights.filter((light) => light.group === action.targetGroup);
                    if (groupLights.length) {
                        const on = payload.on != null ? Boolean(payload.on) : !(groupLights[0] && this.stateFor(groupLights[0].lightId).lightOn === false);
                        await this.applyLightIds(groupLights.map((light) => light.lightId), payload.on != null ? Boolean(payload.on) : on);
                    }
                }
            }
        }

        const busTargets = targets.length ? targets : [action?.targetKhetId || ''];
        for (const targetKhetId of busTargets) {
            this.dispatchBus({
                sourceKhetId,
                targetKhetId,
                targetGroup: action?.targetGroup || '',
                event: eventName,
                payload,
                fromRemote,
                hopDepth,
                eventId: `${id}:${targetKhetId || 'group'}`,
            });
        }

        if (!fromRemote && this.broadcast) {
            await this.broadcastEmit({
                sourceKhetId,
                targetKhetId: action?.targetKhetId || '',
                targetGroup: action?.targetGroup || '',
                event: eventName,
                payload: this.payloadWithResolvedState(eventName, targets, payload),
                eventId: id,
                persistState: Boolean(persistState),
            });
        }
        if (persistState) {
            try {
                const { worldStateRuntime } = await import('./worldStateRuntime.js');
                const customVars = !isBuiltinEmitEvent(eventName) && payload && typeof payload === 'object'
                    ? Object.entries(payload).map(([key, value]) => [key, String(value)])
                    : null;
                await worldStateRuntime.notePersistentChange({
                    khetIds: targets.length ? targets : busTargets.filter(Boolean),
                    persistState: true,
                    fromRemote,
                    customVars,
                    emitRuntime: this,
                });
            } catch (error) {
                log.debug('Persistent worldState write skipped', error);
            }
        }
        return { ok: true, eventId: id, targets };
    }

    payloadWithResolvedState(eventName, targets, payload) {
        if (!targets.length) return payload;
        const state = this.stateFor(targets[0]);
        if (eventName === 'toggle_emissive' || eventName === 'set_luminosity') {
            return { ...payload, on: state.luminosityOn, intensity: state.intensity, color: state.color };
        }
        if (eventName === 'toggle_visible') return { ...payload, visible: state.visible, on: state.visible };
        if (eventName === 'toggle_door') return { ...payload, open: state.doorOpen, on: state.doorOpen };
        if (eventName === 'toggle_light') return { ...payload, on: state.lightOn };
        return payload;
    }

    async broadcastEmit(event) {
        try {
            const { online } = await import('../network/peermesh.js');
            online?.send?.('interactionemit', event);
        } catch { /* peer sync is best-effort */ }
    }

    async applyRemoteEmit(event) {
        if (!event?.event) return false;
        await this.executeEmit({
            event: event.event,
            targetKhetId: event.targetKhetId,
            targetGroup: event.targetGroup,
            payload: event.payload,
        }, {
            sourceKhetId: event.sourceKhetId,
            fromRemote: true,
            eventId: event.eventId,
            persistState: Boolean(event.persistState),
        });
        return true;
    }

    applyStates(list = []) {
        for (const item of Array.isArray(list) ? list : []) {
            if (!item?.khetId) continue;
            const state = {
                ...defaultObjectState(),
                ...item,
                luminosityOn: Boolean(item.luminosityOn),
                visible: item.visible !== false,
                doorOpen: Boolean(item.doorOpen),
                lightOn: item.lightOn !== false,
                intensity: clampLuminosity(item.intensity ?? DEFAULT_LUMINOSITY),
                color: normalizeEmissiveColor(item.color || DEFAULT_EMISSIVE_COLOR),
            };
            this.states.set(item.khetId, state);
            const mesh = findKhetMesh(item.khetId);
            if (mesh) {
                applyEmissiveToObject(mesh, {
                    on: state.luminosityOn,
                    intensity: state.intensity,
                    color: state.color,
                    sceneRoots: sceneObjects,
                });
                applyVisibilityToObject(mesh, state.visible, { world: viewerState.world });
                applyDoorOpenToObject(mesh, Boolean(state.doorOpen), { world: viewerState.world });
            }
            this.toggleAssociatedLights(mesh, {}, [], state.lightOn, {}, item.khetId);
        }
        return this.snapshotStates();
    }
}

export const interactionEmitRuntime = new InteractionEmitRuntime();

/**
 * Apply remote interaction emit.
 * @param {*} event
 * @returns {Promise<*>}
 */
export async function applyRemoteInteractionEmit(event) {
    return interactionEmitRuntime.applyRemoteEmit(event);
}

/**
 * Apply remote interaction states.
 * @param {*} list
 * @returns {*}
 */
export function applyRemoteInteractionStates(list) {
    if (!Array.isArray(list) || !list.length) {
        return interactionEmitRuntime.restoreAuthoredDefaults();
    }
    return interactionEmitRuntime.applyStates(list);
}

/**
 * Snapshot interaction states.
 * @returns {*}
 */
export function snapshotInteractionStates() {
    return interactionEmitRuntime.snapshotStates();
}
