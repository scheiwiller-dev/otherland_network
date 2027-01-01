/**
 * Screen metadata shape shared by the editor, TreeHouse store, PeerJS, and user nodes.
 * Only lightweight fields are persisted; media never travels through canisters.
 */
import { detectScreenKind, normalizeScreenMode, validateScreenUrl } from './url.js';

export const SCREEN_ASPECTS = ['16:9', '4:3', '1:1', '9:16'];
export const DEFAULT_SCREEN_VIEW_DISTANCE = 36;
export const MAX_SCREENS = 32;

export const ASPECT_SIZE = {
    '16:9': { width: 1.6, height: 0.9 },
    '4:3': { width: 1.6, height: 1.2 },
    '1:1': { width: 1.2, height: 1.2 },
    '9:16': { width: 0.9, height: 1.6 },
};

function uid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `screen-${crypto.randomUUID()}`;
    }
    return `screen-${Math.random().toString(16).slice(2)}`;
}

function vec3(value, fallback = [0, 0, 0]) {
    if (Array.isArray(value) && value.length >= 3) {
        return [Number(value[0]) || 0, Number(value[1]) || 0, Number(value[2]) || 0];
    }
    if (value && typeof value === 'object') {
        return [Number(value.x) || 0, Number(value.y) || 0, Number(value.z) || 0];
    }
    return [...fallback];
}

/**
 * Normalize aspect.
 * @param {*} aspect
 * @returns {*}
 */
export function normalizeAspect(aspect) {
    return SCREEN_ASPECTS.includes(aspect) ? aspect : '16:9';
}

/**
 * Size for aspect.
 * @param {*} aspect
 * @returns {object}
 */
export function sizeForAspect(aspect) {
    return { ...ASPECT_SIZE[normalizeAspect(aspect)] };
}

/**
 * Normalize screen definition.
 * @param {object} raw
 * @returns {void}
 */
export function normalizeScreenDefinition(raw = {}) {
    const aspect = normalizeAspect(raw.aspect);
    const size = sizeForAspect(aspect);
    const urlCheck = raw.url ? validateScreenUrl(raw.url) : { ok: false, url: '' };
    const mode = normalizeScreenMode(raw.mode);
    const detected = urlCheck.ok ? detectScreenKind(urlCheck.url, mode) : null;
    return {
        id: raw.id || raw.screenId || uid(),
        url: urlCheck.ok ? urlCheck.url : String(raw.url || '').trim(),
        mode,
        title: String(raw.title || '').slice(0, 80),
        aspect,
        width: Number(raw.width) > 0 ? Number(raw.width) : size.width,
        height: Number(raw.height) > 0 ? Number(raw.height) : size.height,
        position: vec3(raw.position, [0, 1.4, 0]),
        rotation: vec3(raw.rotation, [0, 0, 0]),
        scale: vec3(raw.scale, [1, 1, 1]).map((value) => (value === 0 ? 1 : value)),
        muted: raw.muted !== false,
        loop: raw.loop !== false,
        autoplay: raw.autoplay !== false,
        interactive: Boolean(raw.interactive),
        viewDistance: Number(raw.viewDistance) > 0 ? Number(raw.viewDistance) : DEFAULT_SCREEN_VIEW_DISTANCE,
        playback: detected?.playback || 'none',
    };
}

/**
 * Serialize screen.
 * @param {number} screen
 * @returns {object}
 */
export function serializeScreen(screen) {
    const def = screen?.definition || screen;
    const normalized = normalizeScreenDefinition(def);
    return {
        id: normalized.id,
        url: normalized.url,
        mode: normalized.mode,
        title: normalized.title,
        aspect: normalized.aspect,
        width: normalized.width,
        height: normalized.height,
        position: [...normalized.position],
        rotation: [...normalized.rotation],
        scale: [...normalized.scale],
        muted: normalized.muted,
        loop: normalized.loop,
        autoplay: normalized.autoplay,
        interactive: normalized.interactive,
        viewDistance: normalized.viewDistance,
    };
}

/**
 * Serialize screen list.
 * @param {Array} screens
 * @returns {*}
 */
export function serializeScreenList(screens = []) {
    return (Array.isArray(screens) ? screens : []).slice(0, MAX_SCREENS).map((entry) => serializeScreen(entry));
}

/**
 * Screen to canister.
 * @param {number} screen
 * @returns {object}
 */
export function screenToCanister(screen) {
    const def = serializeScreen(screen);
    return {
        screenId: def.id,
        url: def.url,
        mode: def.mode,
        title: def.title,
        aspect: def.aspect,
        position: def.position,
        rotation: def.rotation,
        scale: def.scale,
        muted: def.muted,
        loopVideo: def.loop,
        autoplay: def.autoplay,
        interactive: def.interactive,
    };
}

/**
 * Screen from canister.
 * @param {object} raw
 * @returns {void}
 */
export function screenFromCanister(raw = {}) {
    return serializeScreen({
        id: raw.screenId || raw.id,
        url: raw.url,
        mode: raw.mode,
        title: raw.title,
        aspect: raw.aspect,
        position: raw.position,
        rotation: raw.rotation,
        scale: raw.scale,
        muted: raw.muted,
        loop: raw.loopVideo ?? raw.loop,
        autoplay: raw.autoplay,
        interactive: raw.interactive,
    });
}

/**
 * Clone screen definition.
 * @param {number} screen
 * @returns {*}
 */
export function cloneScreenDefinition(screen) {
    return serializeScreen(screen);
}
