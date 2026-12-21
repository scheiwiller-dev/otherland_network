/** Shared TreeHouse / 3D editor environment form binding. */
import {
    DEFAULT_ENVIRONMENT,
    normalizeEnvironmentSettings,
    persistAndApplyEnvironment,
} from '../runtime/environment.js';
import { loadTreehouseEnvironment } from '../storage/treehouseStore.js';

export function readEnvironmentForm(ids) {
    const value = (id) => document.getElementById(id);
    return normalizeEnvironmentSettings({
        skyPreset: value(ids.sky)?.value,
        ambientIntensity: value(ids.ambient)?.value,
        sunIntensity: value(ids.sun)?.value,
        fogEnabled: Boolean(value(ids.fogEnabled)?.checked),
        fogDensity: value(ids.fogDensity)?.value,
        fogNear: value(ids.fogNear)?.value,
        fogFar: value(ids.fogFar)?.value,
    });
}

export function writeEnvironmentForm(ids, settings = loadTreehouseEnvironment()) {
    const env = normalizeEnvironmentSettings({ ...DEFAULT_ENVIRONMENT, ...settings });
    const set = (id, next, prop = 'value') => {
        const el = document.getElementById(id);
        if (el) el[prop] = next;
    };
    set(ids.sky, env.skyPreset);
    set(ids.ambient, env.ambientIntensity);
    set(ids.sun, env.sunIntensity);
    set(ids.fogEnabled, env.fogEnabled, 'checked');
    set(ids.fogDensity, env.fogDensity);
    set(ids.fogNear, env.fogNear);
    set(ids.fogFar, env.fogFar);
    return env;
}

export function bindEnvironmentForm(ids, { live = true, onSave } = {}) {
    const apply = () => {
        const env = persistAndApplyEnvironment(readEnvironmentForm(ids));
        if (typeof onSave === 'function') onSave(env);
        return env;
    };
    writeEnvironmentForm(ids);
    for (const id of Object.values(ids)) {
        const el = document.getElementById(id);
        if (!el || el.dataset.envBound === '1') continue;
        el.dataset.envBound = '1';
        el.addEventListener('change', () => {
            if (live) apply();
        });
        el.addEventListener('input', () => {
            if (live) apply();
        });
    }
    return { apply, refresh: () => writeEnvironmentForm(ids) };
}

export const TREEHOUSE_ENV_IDS = {
    sky: 'treehouse-sky-preset',
    ambient: 'treehouse-ambient',
    sun: 'treehouse-sun',
    fogEnabled: 'treehouse-fog-enabled',
    fogDensity: 'treehouse-fog-density',
    fogNear: 'treehouse-fog-near',
    fogFar: 'treehouse-fog-far',
};

export const EDITOR_ENV_IDS = {
    sky: 'scene-editor-sky-preset',
    ambient: 'scene-editor-ambient',
    sun: 'scene-editor-sun',
    fogEnabled: 'scene-editor-fog-enabled',
    fogDensity: 'scene-editor-fog-density',
    fogNear: 'scene-editor-fog-near',
    fogFar: 'scene-editor-fog-far',
};
