/**
 * Compact persistent interaction-state records.
 * Ephemeral PeerJS snapshots stay in emitRuntime; this module only shapes
 * the opt-in living-world store used by TreeHouse localStorage and user_node.
 */
import {
    clampLuminosity,
    DEFAULT_EMISSIVE_COLOR,
    DEFAULT_LUMINOSITY,
    normalizeEmissiveColor,
} from './emitEvents.js';
import { defaultObjectState } from './targetActions.js';

export const MAX_WORLD_STATE_ENTRIES = 256;
export const MAX_CUSTOM_VARS = 16;
export const MAX_CUSTOM_VAR_KEY = 40;
export const MAX_CUSTOM_VAR_VALUE = 120;
export const MAX_WORLD_STATE_KHET_ID = 80;

function text(value, max) {
    return String(value || '').slice(0, max);
}

function optionalNumber(value) {
    if (value == null || value === '') return null;
    if (Array.isArray(value)) return optionalNumber(value[0]);
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

function optionalBool(value) {
    if (value == null) return null;
    if (Array.isArray(value)) return value.length ? Boolean(value[0]) : null;
    return Boolean(value);
}

function optionalText(value, max) {
    if (value == null) return null;
    if (Array.isArray(value)) return optionalText(value[0], max);
    const next = text(value, max);
    return next || null;
}

export function normalizeCustomVars(input) {
    const pairs = [];
    const seen = new Set();
    const push = (key, value) => {
        const nextKey = text(key, MAX_CUSTOM_VAR_KEY).trim();
        if (!nextKey || seen.has(nextKey)) return;
        seen.add(nextKey);
        pairs.push([nextKey, text(value, MAX_CUSTOM_VAR_VALUE)]);
    };
    if (Array.isArray(input)) {
        for (const item of input) {
            if (Array.isArray(item) && item.length >= 2) push(item[0], item[1]);
            else if (item && typeof item === 'object') push(item.key ?? item[0], item.value ?? item[1]);
        }
    } else if (input && typeof input === 'object') {
        for (const [key, value] of Object.entries(input)) push(key, value);
    }
    return pairs.slice(0, MAX_CUSTOM_VARS);
}

export function customVarsToObject(vars = []) {
    const out = {};
    for (const [key, value] of normalizeCustomVars(vars)) out[key] = value;
    return out;
}

export function normalizeWorldStateEntry(input = {}) {
    const khetId = text(input.khetId, MAX_WORLD_STATE_KHET_ID).trim();
    if (!khetId) return null;
    const luminosity = optionalNumber(input.luminosity ?? input.intensity);
    return {
        khetId,
        luminosity: luminosity == null ? null : clampLuminosity(luminosity, 0),
        emissiveColor: optionalText(input.emissiveColor ?? input.color, 16),
        open: optionalBool(input.open ?? input.doorOpen),
        visible: optionalBool(input.visible),
        lightOn: optionalBool(input.lightOn),
        customVars: normalizeCustomVars(input.customVars),
        updatedAt: Number.isFinite(Number(input.updatedAt)) ? Number(input.updatedAt) : 0,
    };
}

export function serializeWorldStateList(list = []) {
    const seen = new Set();
    const out = [];
    for (const item of Array.isArray(list) ? list : []) {
        const entry = normalizeWorldStateEntry(item);
        if (!entry || seen.has(entry.khetId)) continue;
        seen.add(entry.khetId);
        out.push(entry);
        if (out.length >= MAX_WORLD_STATE_ENTRIES) break;
    }
    return out;
}

export function worldStateFromObjectState(khetId, state = {}, extras = {}) {
    const current = { ...defaultObjectState(), ...state };
    const luminosityOn = Boolean(current.luminosityOn);
    return normalizeWorldStateEntry({
        khetId,
        luminosity: luminosityOn ? clampLuminosity(current.intensity ?? DEFAULT_LUMINOSITY) : 0,
        emissiveColor: normalizeEmissiveColor(current.color || DEFAULT_EMISSIVE_COLOR),
        open: Boolean(current.doorOpen),
        visible: current.visible !== false,
        lightOn: current.lightOn !== false,
        customVars: extras.customVars || current.customVars || [],
        updatedAt: extras.updatedAt || Date.now(),
    });
}

export function objectStateFromWorldState(entry) {
    const item = normalizeWorldStateEntry(entry) || {};
    const luminosity = item.luminosity;
    const luminosityOn = luminosity != null ? luminosity > 0 : false;
    return {
        ...defaultObjectState(),
        luminosityOn,
        intensity: luminosityOn ? clampLuminosity(luminosity) : (luminosity ?? DEFAULT_LUMINOSITY),
        color: normalizeEmissiveColor(item.emissiveColor || DEFAULT_EMISSIVE_COLOR),
        visible: item.visible !== false,
        doorOpen: Boolean(item.open),
        lightOn: item.lightOn !== false,
        customVars: customVarsToObject(item.customVars),
    };
}

export function worldStateToCanister(entry) {
    const item = normalizeWorldStateEntry(entry);
    if (!item) return null;
    return {
        khetId: item.khetId,
        luminosity: item.luminosity == null ? [] : [item.luminosity],
        emissiveColor: item.emissiveColor == null ? [] : [item.emissiveColor],
        open: item.open == null ? [] : [item.open],
        visible: item.visible == null ? [] : [item.visible],
        lightOn: item.lightOn == null ? [] : [item.lightOn],
        customVars: item.customVars,
        updatedAt: item.updatedAt || 0,
    };
}

export function worldStateFromCanister(raw) {
    return normalizeWorldStateEntry(raw || {});
}

export function mergeWorldStateEntries(existing = [], incoming = []) {
    const map = new Map();
    for (const item of serializeWorldStateList(existing)) map.set(item.khetId, item);
    for (const item of serializeWorldStateList(incoming)) {
        const previous = map.get(item.khetId) || {};
        map.set(item.khetId, normalizeWorldStateEntry({ ...previous, ...item, khetId: item.khetId }));
    }
    return [...map.values()].slice(0, MAX_WORLD_STATE_ENTRIES);
}

export function dropWorldStateKhet(list = [], khetId) {
    const id = String(khetId || '');
    return serializeWorldStateList(list).filter((entry) => entry.khetId !== id);
}
