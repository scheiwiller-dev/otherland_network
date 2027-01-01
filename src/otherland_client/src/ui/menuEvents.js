/** Tiny UI event bridge so gameplay modules do not import the menu composition root. */
export { keys } from '../input/keys.js';

let escapeHandler = () => {};
let showLoggedInUIHandler = () => {};

export let userIsInWorld = false;
let keepHudOnUnlock = false;

/**
 * Mark keep hud on unlock.
 * @returns {void}
 */
export function markKeepHudOnUnlock() {
    keepHudOnUnlock = true;
}

/**
 * Consume keep hud on unlock.
 * @returns {*}
 */
export function consumeKeepHudOnUnlock() {
    const keep = keepHudOnUnlock;
    keepHudOnUnlock = false;
    return keep;
}

/**
 * Register escape handler.
 * @param {*} handler
 * @returns {void}
 */
export function registerEscapeHandler(handler) {
    escapeHandler = typeof handler === 'function' ? handler : () => {};
}

/**
 * Esc button press.
 * @returns {*}
 */
export function escButtonPress() {
    return escapeHandler();
}

/**
 * Set user is in world.
 * @param {*} value
 * @returns {void}
 */
export function setUserIsInWorld(value) {
    userIsInWorld = Boolean(value);
}

/**
 * Register show logged in UI.
 * @param {*} handler
 * @returns {void}
 */
export function registerShowLoggedInUI(handler) {
    showLoggedInUIHandler = typeof handler === 'function' ? handler : () => {};
}

/**
 * Show logged in UI.
 * @returns {*}
 */
export function showLoggedInUI() {
    return showLoggedInUIHandler();
}
