/**
 * Built-in Object-to-Object event names and luminosity defaults.
 */

export const INTERACTION_EMIT_EVENTS = [
    'toggle_emissive',
    'set_luminosity',
    'toggle_light',
    'toggle_door',
    'toggle_visible',
    'custom',
];

export const BUILTIN_EMIT_EVENTS = INTERACTION_EMIT_EVENTS.filter((name) => name !== 'custom');

export const DEFAULT_LUMINOSITY = 1.5;
export const MIN_LUMINOSITY = 0;
export const MAX_LUMINOSITY = 5;
export const DEFAULT_EMISSIVE_COLOR = '#ffd9a0';

/**
 * Return whether builtin emit event.
 * @param {*} event
 * @returns {boolean}
 */
export function isBuiltinEmitEvent(event) {
    return BUILTIN_EMIT_EVENTS.includes(String(event || ''));
}

/**
 * Clamp luminosity.
 * @param {*} value
 * @param {*} fallback
 * @returns {*}
 */
export function clampLuminosity(value, fallback = DEFAULT_LUMINOSITY) {
    const n = Number(value);
    const resolved = Number.isFinite(n) ? n : fallback;
    return Math.max(MIN_LUMINOSITY, Math.min(MAX_LUMINOSITY, resolved));
}

/**
 * Normalize emissive color.
 * @param {*} value
 * @param {*} fallback
 * @returns {*}
 */
export function normalizeEmissiveColor(value, fallback = DEFAULT_EMISSIVE_COLOR) {
    const text = String(value || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(text)) return text.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(text)) {
        return `#${text[1]}${text[1]}${text[2]}${text[2]}${text[3]}${text[3]}`.toLowerCase();
    }
    return fallback;
}

/**
 * Emit event kind.
 * @param {*} event
 * @returns {*}
 */
export function emitEventKind(event) {
    const name = String(event || '');
    if (INTERACTION_EMIT_EVENTS.includes(name)) return name;
    return name ? 'custom' : 'custom';
}

/**
 * Custom emit event name.
 * @param {*} event
 * @returns {string}
 */
export function customEmitEventName(event) {
    const name = String(event || '').trim();
    if (!name || INTERACTION_EMIT_EVENTS.includes(name)) return '';
    return name.slice(0, 80);
}
