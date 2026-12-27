import { describe, expect, it } from 'vitest';
import { cleanMenuAfterWorldExit } from './worldRuntime.js';

function element(id, extras = {}) {
    return {
        id,
        style: { display: 'block' },
        textContent: 'This world is in Maintenance. Live visitors cannot join.',
        classList: {
            values: new Set(),
            add(name) { this.values.add(name); },
            remove(name) { this.values.delete(name); },
        },
        ...extras,
    };
}

describe('maintenance eject menu cleanup', () => {
    it('hides the banner, walk prompt, and live HUD and marks the menu open', () => {
        const nodes = {
            'main-menu': element('main-menu'),
            'game-menu': element('game-menu'),
            guiLayer: element('guiLayer'),
            'world-lifecycle-banner': element('world-lifecycle-banner'),
            'walk-prompt': element('walk-prompt'),
            interactionHint: element('interactionHint'),
        };
        nodes.interactionHint.classList.values.add('is-visible');
        const bodyClasses = new Set();
        const doc = {
            body: { classList: { add(name) { bodyClasses.add(name); } } },
            getElementById(id) { return nodes[id] || null; },
        };
        cleanMenuAfterWorldExit(doc);
        expect(nodes['main-menu'].style.display).toBe('flex');
        expect(nodes.guiLayer.style.display).toBe('none');
        expect(nodes['world-lifecycle-banner'].style.display).toBe('none');
        expect(nodes['world-lifecycle-banner'].classList.values.has('hidden')).toBe(true);
        expect(nodes['walk-prompt'].classList.values.has('hidden')).toBe(true);
        expect(nodes.interactionHint.classList.values.has('is-visible')).toBe(false);
        expect(bodyClasses.has('main-menu-open')).toBe(true);
    });
});
