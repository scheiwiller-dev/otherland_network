/** Tiny UI event bridge so gameplay modules do not import the menu composition root. */
export { keys } from '../input/keys.js';

let escapeHandler = () => {};
let showLoggedInUIHandler = () => {};

export let userIsInWorld = false;
let keepHudOnUnlock = false;

export function markKeepHudOnUnlock() {
    keepHudOnUnlock = true;
}

export function consumeKeepHudOnUnlock() {
    const keep = keepHudOnUnlock;
    keepHudOnUnlock = false;
    return keep;
}

export function registerEscapeHandler(handler) {
    escapeHandler = typeof handler === 'function' ? handler : () => {};
}

export function escButtonPress() {
    return escapeHandler();
}

export function setUserIsInWorld(value) {
    userIsInWorld = Boolean(value);
}

export function registerShowLoggedInUI(handler) {
    showLoggedInUIHandler = typeof handler === 'function' ? handler : () => {};
}

export function showLoggedInUI() {
    return showLoggedInUIHandler();
}
