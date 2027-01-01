/**
 * Visitor HUD for nearby in-world screens: mute, pause, interact, open link.
 */
import { screenRuntime } from '../runtime/screens.js';
import { nodeSettings } from '../runtime/nodeState.js';

/**
 * Initialize screen visitor hud.
 * @param {*} doc
 * @returns {*}
 */
export function initScreenVisitorHud(doc = globalThis.document) {
    if (!doc) return;
    const bind = (selector, handler) => {
        const button = doc.querySelector(selector);
        if (!button || button.dataset.bound === '1') return;
        button.dataset.bound = '1';
        button.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            handler();
        });
    };
    bind('[data-screen-mute]', () => screenRuntime.toggleVisitorMute());
    bind('[data-screen-pause]', () => screenRuntime.toggleVisitorPause());
    bind('[data-screen-interact]', () => {
        if (nodeSettings.canInteract === false) return;
        screenRuntime.toggleVisitorInteract();
    });
    bind('[data-screen-open]', () => screenRuntime.openVisitorLink());
    bind('[data-screen-release]', () => screenRuntime.manager?.setInteractive(null, false));

    if (typeof window !== 'undefined' && !resizeBound) {
        resizeBound = true;
        window.addEventListener('resize', () => {
            const renderer = screenRuntime.manager?.cssRenderer;
            if (renderer) renderer.setSize(window.innerWidth, window.innerHeight);
        });
    }
}

let resizeBound = false;
