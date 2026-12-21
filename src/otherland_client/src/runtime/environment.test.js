import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
    DEFAULT_ENVIRONMENT,
    applyEnvironmentSettings,
    applySkyDome,
    normalizeEnvironmentSettings,
    skyPresetColors,
} from './environment.js';
import {
    loadTreehouseEnvironment,
    saveTreehouseEnvironment,
} from '../storage/treehouseStore.js';

function memoryStorage(initial = {}) {
    const data = { ...initial };
    return {
        getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
        setItem(key, value) { data[key] = String(value); },
    };
}

describe('environment settings', () => {
    it('defaults unknown presets and missing fog fields', () => {
        expect(normalizeEnvironmentSettings({})).toEqual(DEFAULT_ENVIRONMENT);
        expect(normalizeEnvironmentSettings({ skyPreset: 'storm' }).skyPreset).toBe('day');
        expect(normalizeEnvironmentSettings({ skyPreset: 'night', fogEnabled: true }).skyPreset).toBe('night');
        expect(normalizeEnvironmentSettings({ skyPreset: 'nebula' }).skyPreset).toBe('neon');
        expect(normalizeEnvironmentSettings({ skyPreset: 'starfield' }).skyPreset).toBe('starfield');
    });

    it('returns distinct colors for sunset and night', () => {
        expect(skyPresetColors('sunset').horizon).not.toBe(skyPresetColors('day').horizon);
        expect(skyPresetColors('night').zenith).not.toBe(skyPresetColors('day').zenith);
    });

    it('applies sky uniforms, light intensity, and optional fog', () => {
        const scene = new THREE.Scene();
        const ambientLight = new THREE.AmbientLight(0xffffff, 1);
        const sunLight = new THREE.DirectionalLight(0xffffff, 1);
        applySkyDome(scene);

        applyEnvironmentSettings({
            skyPreset: 'sunset',
            ambientIntensity: 0.4,
            sunIntensity: 0.7,
            fogEnabled: true,
            fogNear: 12,
            fogFar: 80,
        }, { scene, ambientLight, sunLight });

        const dome = scene.getObjectByName('otherland-sky-dome');
        expect(dome.material.uniforms.horizon.value.getHex()).toBe(skyPresetColors('sunset').horizon);
        expect(ambientLight.intensity).toBe(0.4);
        expect(sunLight.intensity).toBe(0.7);
        expect(sunLight.position.y).toBeGreaterThan(0);
        expect(scene.fog).toBeInstanceOf(THREE.Fog);
        expect(scene.fog.near).toBe(12);
        expect(scene.fog.far).toBe(80);

        applyEnvironmentSettings({ fogEnabled: false }, { scene, ambientLight, sunLight });
        expect(scene.fog).toBeNull();
    });

    it('round-trips TreeHouse environment settings through storage', () => {
        const storage = memoryStorage();
        saveTreehouseEnvironment({ skyPreset: 'night', fogEnabled: true, fogDensity: 0.02 }, storage);
        expect(loadTreehouseEnvironment(storage)).toMatchObject({
            skyPreset: 'night',
            fogEnabled: true,
            fogDensity: 0.02,
        });
    });
});
