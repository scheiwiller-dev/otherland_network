/** Pure atmosphere helpers: sky presets, colors, and sun direction. */

export const SKY_PRESET_IDS = ['day', 'sunset', 'night', 'starfield', 'neon', 'custom'];

export const ATMOSPHERE_PRESETS = {
    day: {
        zenith: '#3d8ec9',
        horizon: '#c5e4f3',
        ground: '#8ea37a',
        ambient: '#ffffff',
        sun: '#ffffff',
        fog: '#c5e4f3',
        hemisphereSky: '#9fd0ef',
        hemisphereGround: '#6f8f62',
    },
    sunset: {
        zenith: '#3a2a62',
        horizon: '#f0a15a',
        ground: '#6b4a3a',
        ambient: '#ffd2b0',
        sun: '#ffb070',
        fog: '#e8a06a',
        hemisphereSky: '#f0a15a',
        hemisphereGround: '#6b4a3a',
    },
    night: {
        zenith: '#070b1c',
        horizon: '#1a2744',
        ground: '#121820',
        ambient: '#8aa0c8',
        sun: '#9bb0d8',
        fog: '#121a2c',
        hemisphereSky: '#1a2744',
        hemisphereGround: '#121820',
    },
    starfield: {
        zenith: '#02040c',
        horizon: '#0b1530',
        ground: '#070910',
        ambient: '#6d7ea8',
        sun: '#c9d6ff',
        fog: '#070b16',
        hemisphereSky: '#1a2744',
        hemisphereGround: '#070910',
    },
    neon: {
        zenith: '#12061f',
        horizon: '#ff3cac',
        ground: '#1a0b2e',
        ambient: '#7af0ff',
        sun: '#ff7ad9',
        fog: '#2a1050',
        hemisphereSky: '#7af0ff',
        hemisphereGround: '#2a1050',
    },
    custom: {
        zenith: '#3d8ec9',
        horizon: '#c5e4f3',
        ground: '#8ea37a',
        ambient: '#ffffff',
        sun: '#ffffff',
        fog: '#c5e4f3',
        hemisphereSky: '#9fd0ef',
        hemisphereGround: '#6f8f62',
    },
};

export const DEFAULT_ATMOSPHERE = {
    skyPreset: 'day',
    zenith: ATMOSPHERE_PRESETS.day.zenith,
    horizon: ATMOSPHERE_PRESETS.day.horizon,
    ground: ATMOSPHERE_PRESETS.day.ground,
    sunAzimuth: 35,
    sunElevation: 52,
    sunColor: ATMOSPHERE_PRESETS.day.sun,
    sunIntensity: 1,
    ambientColor: ATMOSPHERE_PRESETS.day.ambient,
    ambientIntensity: 1,
    hemisphereSky: ATMOSPHERE_PRESETS.day.hemisphereSky,
    hemisphereGround: ATMOSPHERE_PRESETS.day.hemisphereGround,
    hemisphereIntensity: 0.35,
    fogEnabled: false,
    fogColor: ATMOSPHERE_PRESETS.day.fog,
    fogDensity: 0.028,
    fogNear: 6,
    fogFar: 28,
    horizonShell: 'none',
};

export const HORIZON_SHELLS = ['none', 'mountains', 'ocean', 'city', 'isles'];

/**
 * Normalize sky preset.
 * @param {*} value
 * @returns {string}
 */
export function normalizeSkyPreset(value) {
    const key = String(value || '').toLowerCase();
    if (key === 'nebula') return 'neon';
    return SKY_PRESET_IDS.includes(key) ? key : 'day';
}

/**
 * Normalize hex color.
 * @param {*} value
 * @param {string} fallback
 * @returns {*}
 */
export function normalizeHexColor(value, fallback = '#ffffff') {
    const text = String(value || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(text)) return text.toLowerCase();
    if (/^[0-9a-fA-F]{6}$/.test(text)) return `#${text.toLowerCase()}`;
    if (Number.isFinite(Number(value))) {
        return `#${(Number(value) >>> 0).toString(16).padStart(6, '0')}`;
    }
    return fallback;
}

/**
 * Hex to int.
 * @param {*} value
 * @param {*} fallback
 * @returns {*}
 */
export function hexToInt(value, fallback = 0xffffff) {
    const hex = normalizeHexColor(value, null);
    if (!hex) return fallback;
    return Number.parseInt(hex.slice(1), 16);
}

function numberOr(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

/**
 * Preset atmosphere.
 * @param {string} preset
 * @returns {object}
 */
export function presetAtmosphere(preset = 'day') {
    const key = normalizeSkyPreset(preset);
    const colors = ATMOSPHERE_PRESETS[key] || ATMOSPHERE_PRESETS.day;
    return {
        ...DEFAULT_ATMOSPHERE,
        skyPreset: key,
        zenith: colors.zenith,
        horizon: colors.horizon,
        ground: colors.ground,
        sunColor: colors.sun,
        ambientColor: colors.ambient,
        hemisphereSky: colors.hemisphereSky,
        hemisphereGround: colors.hemisphereGround,
        fogColor: colors.fog,
    };
}

/**
 * Normalize atmosphere.
 * @param {object} input
 * @returns {void}
 */
export function normalizeAtmosphere(input = {}) {
    const skyPreset = normalizeSkyPreset(input.skyPreset);
    const preset = presetAtmosphere(skyPreset);
    const custom = skyPreset === 'custom';
    return {
        skyPreset,
        zenith: normalizeHexColor(custom ? input.zenith : (input.zenith || preset.zenith), preset.zenith),
        horizon: normalizeHexColor(custom ? input.horizon : (input.horizon || preset.horizon), preset.horizon),
        ground: normalizeHexColor(custom ? input.ground : (input.ground || preset.ground), preset.ground),
        sunAzimuth: numberOr(input.sunAzimuth, DEFAULT_ATMOSPHERE.sunAzimuth),
        sunElevation: Math.max(-10, Math.min(89, numberOr(input.sunElevation, DEFAULT_ATMOSPHERE.sunElevation))),
        sunColor: normalizeHexColor(input.sunColor || preset.sunColor, preset.sunColor),
        sunIntensity: Math.max(0, numberOr(input.sunIntensity, DEFAULT_ATMOSPHERE.sunIntensity)),
        ambientColor: normalizeHexColor(input.ambientColor || preset.ambientColor, preset.ambientColor),
        ambientIntensity: Math.max(0, numberOr(input.ambientIntensity, DEFAULT_ATMOSPHERE.ambientIntensity)),
        hemisphereSky: normalizeHexColor(input.hemisphereSky || preset.hemisphereSky, preset.hemisphereSky),
        hemisphereGround: normalizeHexColor(input.hemisphereGround || preset.hemisphereGround, preset.hemisphereGround),
        hemisphereIntensity: Math.max(0, numberOr(input.hemisphereIntensity, DEFAULT_ATMOSPHERE.hemisphereIntensity)),
        fogEnabled: Boolean(input.fogEnabled),
        fogColor: normalizeHexColor(input.fogColor || preset.fogColor, preset.fogColor),
        fogDensity: Math.max(0, numberOr(input.fogDensity, DEFAULT_ATMOSPHERE.fogDensity)),
        fogNear: Math.max(0, numberOr(input.fogNear, DEFAULT_ATMOSPHERE.fogNear)),
        fogFar: Math.max(1, numberOr(input.fogFar, DEFAULT_ATMOSPHERE.fogFar)),
        horizonShell: HORIZON_SHELLS.includes(input.horizonShell) ? input.horizonShell : 'none',
    };
}

/**
 * Sun direction.
 * @param {*} azimuthDeg
 * @param {*} elevationDeg
 * @returns {object}
 */
export function sunDirection(azimuthDeg, elevationDeg) {
    const azimuth = (Number(azimuthDeg) || 0) * Math.PI / 180;
    const elevation = (Number(elevationDeg) || 0) * Math.PI / 180;
    const cosEl = Math.cos(elevation);
    return {
        x: cosEl * Math.sin(azimuth),
        y: Math.sin(elevation),
        z: cosEl * Math.cos(azimuth),
    };
}

/**
 * Atmosphere from canister.
 * @param {object} raw
 * @returns {*}
 */
export function atmosphereFromCanister(raw) {
    if (!raw) return normalizeAtmosphere();
    return normalizeAtmosphere({
        skyPreset: raw.skyPreset,
        zenith: raw.zenith,
        horizon: raw.horizon,
        ground: raw.ground,
        sunAzimuth: raw.sunAzimuth,
        sunElevation: raw.sunElevation,
        sunColor: raw.sunColor,
        sunIntensity: raw.sunIntensity,
        ambientColor: raw.ambientColor,
        ambientIntensity: raw.ambientIntensity,
        hemisphereSky: raw.hemisphereSky,
        hemisphereGround: raw.hemisphereGround,
        hemisphereIntensity: raw.hemisphereIntensity,
        fogEnabled: raw.fogEnabled,
        fogColor: raw.fogColor,
        fogDensity: raw.fogDensity,
        fogNear: raw.fogNear,
        fogFar: raw.fogFar,
        horizonShell: raw.horizonShell,
    });
}
