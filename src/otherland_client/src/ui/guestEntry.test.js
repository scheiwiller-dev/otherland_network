import { describe, expect, it } from 'vitest';
import { walkPromptText } from './guestEntry.js';
import {
    shouldAutoEnterTreehouse,
    shouldPresentSignInScreen,
    shouldShowWalkPrompt,
    showSignInScreen,
} from './guestEntry.js';

function identity({ anonymous }) {
    return { getPrincipal: () => ({ isAnonymous: () => anonymous }) };
}

describe('start screen entry', () => {
    it('does not auto-open TreeHouse on first load', () => {
        expect(shouldAutoEnterTreehouse(identity({ anonymous: true }), '')).toBe(false);
        expect(shouldAutoEnterTreehouse(null, '')).toBe(false);
        expect(shouldAutoEnterTreehouse(identity({ anonymous: false }), '')).toBe(false);
    });

    it('keeps a TreeHouse invite on the start screen until Guest or Login', () => {
        expect(shouldAutoEnterTreehouse(identity({ anonymous: true }), '?peerId=abc')).toBe(false);
        expect(shouldPresentSignInScreen(identity({ anonymous: true }), '?peerId=abc')).toBe(true);
    });

    it('shows the sign-in screen for anonymous visitors', () => {
        expect(shouldPresentSignInScreen(identity({ anonymous: true }), '')).toBe(true);
        expect(shouldPresentSignInScreen(null, '')).toBe(true);
        expect(shouldPresentSignInScreen(identity({ anonymous: false }), '')).toBe(false);
    });

    it('restores the login buttons when the sign-in screen is shown', () => {
        const lead = { textContent: 'Opening your TreeHouse…' };
        const login = { style: { display: 'none' } };
        const guest = { style: { display: 'none' } };
        const start = {
            classList: { remove: (name) => { start.hidden = name !== 'hidden'; } },
            style: { display: 'none' },
            querySelector: () => lead,
            hidden: true,
        };
        globalThis.document = {
            getElementById(id) {
                if (id === 'start-screen') return start;
                if (id === 'connect-ii-btn') return login;
                if (id === 'continue-guest-btn') return guest;
                return null;
            },
        };

        showSignInScreen();

        expect(start.style.display).toBe('flex');
        expect(start.hidden).toBe(false);
        expect(login.style.display).toBe('');
        expect(guest.style.display).toBe('');
        expect(lead.textContent).toMatch(/Internet Computer/);
    });

    it('uses the node name in the live walk prompt', () => {
        expect(walkPromptText(0)).toBe('Click to look around your TreeHouse');
        expect(walkPromptText(3, 'Otherland E2E Plaza')).toBe('Click to look around Otherland E2E Plaza');
        expect(walkPromptText(2)).toBe('Click to look around');
    });

    it('shows the click-to-look hint on desktop', () => {
        expect(shouldShowWalkPrompt({})).toBe(true);
        expect(shouldShowWalkPrompt({ ontouchstart: true })).toBe(false);
    });
});
