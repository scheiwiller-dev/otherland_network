import { normalizeHexColor } from '../runtime/atmosphere.js';

export const LIGHT_FIXTURES = {
    'warm-lamp': { kind: 'point', label: 'Warm Lamp', color: '#ffc27a', intensity: 1.4, distance: 10 },
    'wall-sconce': { kind: 'point', label: 'Wall Sconce', color: '#ffd9a8', intensity: 1.1, distance: 8 },
    'crystal-orb': { kind: 'point', label: 'Crystal Orb', color: '#9be7ff', intensity: 1.6, distance: 12 },
    spotlight: { kind: 'spot', label: 'Spotlight', color: '#fff4d6', intensity: 2.2, distance: 16, angle: 0.45, penumbra: 0.25 },
};

export const MAX_WORLD_LIGHTS = 16;
export const MAX_SHADOW_LIGHTS = 2;
export const LIGHT_CULL_DISTANCE = 48;

function numberOr(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function vec3(value, fallback = [0, 0, 0]) {
    if (Array.isArray(value) && value.length >= 3) {
        return [numberOr(value[0], fallback[0]), numberOr(value[1], fallback[1]), numberOr(value[2], fallback[2])];
    }
    if (value && typeof value === 'object') {
        return [numberOr(value.x ?? value[0], fallback[0]), numberOr(value.y ?? value[1], fallback[1]), numberOr(value.z ?? value[2], fallback[2])];
    }
    return [...fallback];
}

/**
 * Fixture defaults.
 * @param {string} fixture
 * @returns {*}
 */
export function fixtureDefaults(fixture = 'warm-lamp') {
    return LIGHT_FIXTURES[fixture] || LIGHT_FIXTURES['warm-lamp'];
}

/**
 * Normalize world light.
 * @param {object} input
 * @returns {void}
 */
export function normalizeWorldLight(input = {}) {
    const fixture = LIGHT_FIXTURES[input.fixture] ? input.fixture : (input.kind === 'spot' ? 'spotlight' : 'warm-lamp');
    const defaults = fixtureDefaults(fixture);
    const kind = input.kind === 'spot' || defaults.kind === 'spot' ? 'spot' : 'point';
    return {
        lightId: String(input.lightId || input.id || '').slice(0, 80),
        kind,
        fixture,
        position: vec3(input.position, [0, kind === 'spot' ? 3 : 1.6, 0]),
        rotation: vec3(input.rotation, [kind === 'spot' ? -Math.PI / 2 : 0, 0, 0]),
        color: normalizeHexColor(input.color || defaults.color, defaults.color),
        intensity: Math.max(0, numberOr(input.intensity, defaults.intensity)),
        distance: Math.max(0.5, numberOr(input.distance, defaults.distance)),
        angle: Math.max(0.05, Math.min(1.2, numberOr(input.angle, defaults.angle || 0.45))),
        penumbra: Math.max(0, Math.min(1, numberOr(input.penumbra, defaults.penumbra || 0.2))),
        castShadow: Boolean(input.castShadow),
        emissive: normalizeHexColor(input.emissive || input.color || defaults.color, defaults.color),
        group: String(input.group || '').slice(0, 40),
    };
}

/**
 * Serialize light list.
 * @param {*} list
 * @returns {*}
 */
export function serializeLightList(list = []) {
    return (Array.isArray(list) ? list : [])
        .map(normalizeWorldLight)
        .filter((light) => light.lightId)
        .slice(0, MAX_WORLD_LIGHTS);
}

/**
 * Light to canister.
 * @param {*} light
 * @returns {object}
 */
export function lightToCanister(light) {
    const item = normalizeWorldLight(light);
    return {
        lightId: item.lightId,
        kind: item.kind,
        fixture: item.fixture,
        position: item.position,
        rotation: item.rotation,
        color: item.color,
        intensity: item.intensity,
        distance: item.distance,
        angle: item.angle,
        penumbra: item.penumbra,
        castShadow: item.castShadow,
        emissive: item.emissive,
        group: item.group,
    };
}

/**
 * Light from canister.
 * @param {object} raw
 * @returns {*|null}
 */
export function lightFromCanister(raw) {
    if (!raw) return null;
    return normalizeWorldLight({
        lightId: raw.lightId,
        kind: raw.kind,
        fixture: raw.fixture,
        position: raw.position,
        rotation: raw.rotation,
        color: raw.color,
        intensity: raw.intensity,
        distance: raw.distance,
        angle: raw.angle,
        penumbra: raw.penumbra,
        castShadow: raw.castShadow,
        emissive: raw.emissive,
        group: raw.group,
    });
}

/**
 * Shadow light ids.
 * @param {Array} lights
 * @param {number} cameraPosition
 * @returns {object}
 */
export function shadowLightIds(lights = [], cameraPosition = null) {
    const ranked = serializeLightList(lights)
        .filter((light) => light.castShadow)
        .map((light) => {
            const dx = cameraPosition ? light.position[0] - cameraPosition.x : 0;
            const dy = cameraPosition ? light.position[1] - cameraPosition.y : 0;
            const dz = cameraPosition ? light.position[2] - cameraPosition.z : 0;
            return { id: light.lightId, dist: Math.hypot(dx, dy, dz) };
        })
        .sort((a, b) => a.dist - b.dist);
    return new Set(ranked.slice(0, MAX_SHADOW_LIGHTS).map((entry) => entry.id));
}
