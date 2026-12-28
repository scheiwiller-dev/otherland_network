import { describe, expect, it } from 'vitest';
import {
    LIVE_KEY_LEGEND,
    behaviorHintLabel,
    resolveActionHint,
} from './actionHints.js';

describe('contextual live action hints', () => {
    it('prefers the seated stand-up prompt', () => {
        expect(resolveActionHint({
            seated: true,
            behavior: { type: 'seat' },
        })).toEqual({
            text: '[W/A/S/D] or [Space] Stand up',
            kind: 'seat',
        });
    });

    it('shows E for nearby interactables and F for open portal doors', () => {
        expect(resolveActionHint({ behavior: { type: 'seat' } }).text).toBe('[E] Sit on Chair');
        expect(behaviorHintLabel({ type: 'door' }, { open: false })).toBe('Open Door');
        expect(resolveActionHint({
            portalDoor: { destinationLabel: 'TreeHouse' },
        }).text).toBe('[F] Enter TreeHouse');
        expect(resolveActionHint({
            mobilePortal: { destinationLabel: 'Demo Node' },
        }).text).toBe('Walk through to Demo Node');
    });

    it('falls back to pickup/place and exposes the live key legend', () => {
        expect(resolveActionHint({ holdingObject: true }).text).toBe('[F] Place object');
        expect(resolveActionHint({ interaction: { label: 'Open door' } }).text).toBe('[E] Open door');
        expect(resolveActionHint({
            interaction: { readOnly: true, text: 'Guests can look around, but cannot use world interactions.' },
        }).kind).toBe('interaction-readonly');
        expect(resolveActionHint({})).toBeNull();
        expect(LIVE_KEY_LEGEND).toContain('[Tab] Chat');
        expect(LIVE_KEY_LEGEND).toContain('[,/.] Map Zoom');
    });
});

describe('live key legend visibility', () => {
    it('hides the legend while the walk prompt is on screen', async () => {
        const { setLiveKeyLegendVisible } = await import('./actionHints.js');
        const legend = {
            classList: {
                hidden: true,
                toggle(name, force) { if (name === 'hidden') this.hidden = Boolean(force); },
                contains(name) { return name === 'hidden' && this.hidden; },
            },
            hidden: true,
        };
        const walk = {
            classList: { contains: (name) => name === 'hidden' ? false : false },
            hidden: false,
        };
        const original = globalThis.document;
        globalThis.document = {
            getElementById(id) {
                if (id === 'live-key-legend') return legend;
                if (id === 'walk-prompt') return walk;
                return null;
            },
        };
        try {
            setLiveKeyLegendVisible(true);
            expect(legend.hidden).toBe(true);
            walk.classList.contains = (name) => name === 'hidden';
            setLiveKeyLegendVisible(true);
            expect(legend.hidden).toBe(false);
        } finally {
            globalThis.document = original;
        }
    });
});
