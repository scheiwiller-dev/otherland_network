/** Shared TreeHouse / 3D editor environment form binding. */
import {
    DEFAULT_ENVIRONMENT,
    normalizeEnvironmentSettings,
    persistAndApplyEnvironment,
} from '../runtime/environment.js';
import { presetAtmosphere } from '../runtime/atmosphere.js';
import { loadTreehouseEnvironment } from '../storage/treehouseStore.js';

/**
 * Read environment form.
 * @param {Array} ids
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function readEnvironmentForm(ids) {
    const value = (id) => document.getElementById(id);
    return normalizeEnvironmentSettings({
        skyPreset: value(ids.sky)?.value,
        zenith: value(ids.zenith)?.value,
        horizon: value(ids.horizon)?.value,
        ground: value(ids.ground)?.value,
        sunAzimuth: value(ids.sunAzimuth)?.value,
        sunElevation: value(ids.sunElevation)?.value,
        sunColor: value(ids.sunColor)?.value,
        ambientIntensity: value(ids.ambient)?.value,
        ambientColor: value(ids.ambientColor)?.value,
        sunIntensity: value(ids.sun)?.value,
        hemisphereSky: value(ids.hemisphereSky)?.value,
        hemisphereGround: value(ids.hemisphereGround)?.value,
        hemisphereIntensity: value(ids.hemisphereIntensity)?.value,
        fogEnabled: Boolean(value(ids.fogEnabled)?.checked),
        fogColor: value(ids.fogColor)?.value,
        fogDensity: value(ids.fogDensity)?.value,
        fogNear: value(ids.fogNear)?.value,
        fogFar: value(ids.fogFar)?.value,
        horizonShell: value(ids.horizonShell)?.value,
    });
}

/**
 * Write environment form.
 * @param {Array} ids
 * @param {object} settings
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function writeEnvironmentForm(ids, settings = loadTreehouseEnvironment()) {
    const env = normalizeEnvironmentSettings({ ...DEFAULT_ENVIRONMENT, ...settings });
    const set = (id, next, prop = 'value') => {
        if (!id) return;
        const el = document.getElementById(id);
        if (el) el[prop] = next;
    };
    set(ids.sky, env.skyPreset);
    set(ids.zenith, env.zenith);
    set(ids.horizon, env.horizon);
    set(ids.ground, env.ground);
    set(ids.sunAzimuth, env.sunAzimuth);
    set(ids.sunElevation, env.sunElevation);
    set(ids.sunColor, env.sunColor);
    set(ids.ambient, env.ambientIntensity);
    set(ids.ambientColor, env.ambientColor);
    set(ids.sun, env.sunIntensity);
    set(ids.hemisphereSky, env.hemisphereSky);
    set(ids.hemisphereGround, env.hemisphereGround);
    set(ids.hemisphereIntensity, env.hemisphereIntensity);
    set(ids.fogEnabled, env.fogEnabled, 'checked');
    set(ids.fogColor, env.fogColor);
    set(ids.fogDensity, env.fogDensity);
    set(ids.fogNear, env.fogNear);
    set(ids.fogFar, env.fogFar);
    set(ids.horizonShell, env.horizonShell || 'none');
    const skyEl = ids.sky ? document.getElementById(ids.sky) : null;
    if (skyEl) skyEl.dataset.appliedSky = env.skyPreset;
    const custom = document.getElementById('scene-editor-custom-sky');
    if (custom) custom.classList.toggle('hidden', env.skyPreset !== 'custom');
    return env;
}

/**
 * Bind environment form.
 * @param {Array} ids
 * @param {object} options Fields: live, onSave, persist.
 * @returns {void}
 */
export function bindEnvironmentForm(ids, { live = true, onSave, persist } = {}) {
    let applying = false;
    const apply = async () => {
        if (applying) return;
        applying = true;
        try {
        let next = readEnvironmentForm(ids);
        const currentSky = document.getElementById(ids.sky)?.dataset.appliedSky || '';
        if (next.skyPreset !== 'custom' && currentSky !== next.skyPreset) {
            next = normalizeEnvironmentSettings({
                ...next,
                ...presetAtmosphere(next.skyPreset),
                skyPreset: next.skyPreset,
                fogEnabled: next.fogEnabled,
                fogNear: next.fogNear,
                fogFar: next.fogFar,
                sunAzimuth: next.sunAzimuth,
                sunElevation: next.sunElevation,
                sunIntensity: next.sunIntensity,
                ambientIntensity: next.ambientIntensity,
                hemisphereIntensity: next.hemisphereIntensity,
            });
        }
        const skyEl = document.getElementById(ids.sky);
        if (skyEl) skyEl.dataset.appliedSky = next.skyPreset;
        const env = typeof persist === 'function'
            ? (await persist(next))?.atmosphere || next
            : persistAndApplyEnvironment(next);
        writeEnvironmentForm(ids, env);
        if (typeof onSave === 'function') onSave(env);
        return env;
        } finally {
            applying = false;
        }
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
    zenith: 'scene-editor-sky-zenith',
    horizon: 'scene-editor-sky-horizon',
    ground: 'scene-editor-sky-ground',
    sunAzimuth: 'scene-editor-sun-azimuth',
    sunElevation: 'scene-editor-sun-elevation',
    sunColor: 'scene-editor-sun-color',
    ambient: 'scene-editor-ambient',
    ambientColor: 'scene-editor-ambient-color',
    sun: 'scene-editor-sun',
    hemisphereSky: 'scene-editor-hemi-sky',
    hemisphereGround: 'scene-editor-hemi-ground',
    hemisphereIntensity: 'scene-editor-hemi-intensity',
    fogEnabled: 'scene-editor-fog-enabled',
    fogColor: 'scene-editor-fog-color',
    fogDensity: 'scene-editor-fog-density',
    fogNear: 'scene-editor-fog-near',
    fogFar: 'scene-editor-fog-far',
    horizonShell: 'scene-editor-horizon-shell',
};
