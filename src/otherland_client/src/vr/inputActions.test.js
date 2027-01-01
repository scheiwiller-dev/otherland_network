import { describe, expect, it } from 'vitest';
import {
    applyRadialDeadzone,
    createInputActions,
    detectControllerProfile,
    getProfileMapping,
    HTC_VIVE_MAPPING,
    XR_STANDARD_MAPPING,
} from './inputActions.js';

function button(pressed = false, value = pressed ? 1 : 0, touched = pressed) {
    return { pressed, value, touched };
}

function questGamepad({
    trigger = 0,
    squeeze = false,
    stickX = 0,
    stickY = 0,
    primary = false,
    secondary = false,
    menu = false,
} = {}) {
    return {
        mapping: 'xr-standard',
        buttons: [
            button(trigger >= 0.85, trigger),
            button(squeeze),
            button(false),
            button(false),
            button(primary),
            button(secondary),
            button(false),
            button(menu),
        ],
        axes: [0, 0, stickX, stickY],
    };
}

function viveGamepad({
    trigger = 0,
    squeeze = false,
    padX = 0,
    padY = 0,
    padPressed = false,
    menu = false,
} = {}) {
    return {
        mapping: 'xr-standard',
        buttons: [
            button(trigger >= 0.85, trigger),
            button(squeeze),
            button(padPressed, padPressed ? 1 : 0, padX !== 0 || padY !== 0 || padPressed),
            button(false),
            button(menu),
        ],
        axes: [padX, padY],
    };
}

function source({ handedness, profiles, gamepad }) {
    return { handedness, profiles, gamepad };
}

describe('controller profile detection', () => {
    it('defaults Quest Touch and xr-standard profiles to thumbstick mapping', () => {
        expect(detectControllerProfile(['meta-quest-touch-plus', 'oculus-touch-v3', 'xr-standard'])).toBe('xr-standard');
        expect(detectControllerProfile(['oculus-touch-v3'])).toBe('xr-standard');
        expect(detectControllerProfile([])).toBe('xr-standard');
        expect(getProfileMapping('xr-standard')).toBe(XR_STANDARD_MAPPING);
        expect(XR_STANDARD_MAPPING.locomotionAxes).toEqual([2, 3]);
        expect(XR_STANDARD_MAPPING.primaryButton).toBe(4);
        expect(XR_STANDARD_MAPPING.secondaryButton).toBe(5);
        expect(XR_STANDARD_MAPPING.menuButton).toBe(7);
        expect(XR_STANDARD_MAPPING.squeezeButton).toBe(1);
    });

    it('selects the HTC Vive fallback when the wand profile is present', () => {
        expect(detectControllerProfile(['htc-vive', 'generic-trigger-squeeze-touchpad'])).toBe('htc-vive');
        expect(getProfileMapping('htc-vive')).toBe(HTC_VIVE_MAPPING);
        expect(HTC_VIVE_MAPPING.locomotionAxes).toEqual([0, 1]);
        expect(HTC_VIVE_MAPPING.menuButton).toBe(4);
        expect(HTC_VIVE_MAPPING.squeezeButton).toBe(1);
        expect(HTC_VIVE_MAPPING.menuButton).not.toBe(XR_STANDARD_MAPPING.menuButton);
    });
});

describe('deadzone', () => {
    it('zeros stick values inside the radial deadzone and rescales outside it', () => {
        expect(applyRadialDeadzone(0.05, 0.05, 0.15)).toEqual({ x: 0, y: 0 });
        const filtered = applyRadialDeadzone(0, -1, 0.15);
        expect(filtered.x).toBe(0);
        expect(filtered.y).toBeCloseTo(-1);
        const partial = applyRadialDeadzone(0.575, 0, 0.15);
        expect(partial.x).toBeCloseTo(0.5);
        expect(partial.y).toBe(0);
    });
});

describe('Quest Touch xr-standard mapping', () => {
    it('reads left-stick move from thumbstick axes 2,3 and ignores unused touchpad axes', () => {
        const actions = createInputActions({ deadzone: 0.15 });
        const frame = actions.update([
            source({
                handedness: 'left',
                profiles: ['oculus-touch-v3', 'generic-trigger-squeeze-thumbstick'],
                gamepad: questGamepad({ stickX: 0.8, stickY: -0.9 }),
            }),
        ], { now: 0 });

        expect(frame.left.profile).toBe('xr-standard');
        expect(frame.actions.move.x).toBeGreaterThan(0.5);
        expect(frame.actions.move.y).toBeLessThan(-0.5);
        expect(frame.left.thumbstick.x).toBeCloseTo(0.8);
        expect(frame.left.thumbstick.y).toBeCloseTo(-0.9);
    });

    it('maps A/X and B/Y plus Quest menu button 7', () => {
        const actions = createInputActions();
        const pressed = actions.update([
            source({
                handedness: 'left',
                profiles: ['meta-quest-touch-plus'],
                gamepad: questGamepad({ primary: true, secondary: true, menu: true, squeeze: true, trigger: 1 }),
            }),
        ], { now: 16 });

        expect(pressed.left.select.pressed).toBe(true);
        expect(pressed.left.select.justPressed).toBe(true);
        expect(pressed.left.grab.pressed).toBe(true);
        expect(pressed.left.primaryButton.pressed).toBe(true);
        expect(pressed.left.secondaryButton.pressed).toBe(true);
        expect(pressed.left.menu.pressed).toBe(true);
        expect(pressed.left.menu.justPressed).toBe(true);
        expect(pressed.left.menu.toggled).toBe(true);

        const held = actions.update([
            source({
                handedness: 'left',
                profiles: ['meta-quest-touch-plus'],
                gamepad: questGamepad({ primary: true, secondary: true, menu: true, squeeze: true, trigger: 1 }),
            }),
        ], { now: 32 });
        expect(held.left.select.justPressed).toBe(false);
        expect(held.left.menu.justPressed).toBe(false);
        expect(held.left.menu.toggled).toBe(true);

        const released = actions.update([
            source({
                handedness: 'left',
                profiles: ['meta-quest-touch-plus'],
                gamepad: questGamepad(),
            }),
        ], { now: 48 });
        expect(released.left.select.justReleased).toBe(true);
        expect(released.left.grab.justReleased).toBe(true);
        expect(released.left.menu.justReleased).toBe(true);
        expect(released.left.menu.toggled).toBe(true);
    });

    it('does not treat Quest thumbstick values on axes 0,1 as locomotion', () => {
        const actions = createInputActions({ deadzone: 0.1 });
        const gamepad = questGamepad({ stickX: 0, stickY: 0 });
        gamepad.axes = [0.95, -0.95, 0, 0];
        const frame = actions.update([
            source({
                handedness: 'left',
                profiles: ['oculus-touch-v3'],
                gamepad,
            }),
        ]);
        expect(frame.actions.move).toEqual({ x: 0, y: 0 });
    });
});

describe('HTC Vive touchpad fallback mapping', () => {
    it('drives locomotion from touchpad axes 0,1 instead of thumbstick axes 2,3', () => {
        const actions = createInputActions({ deadzone: 0.1 });
        const frame = actions.update([
            source({
                handedness: 'left',
                profiles: ['htc-vive', 'generic-trigger-squeeze-touchpad'],
                gamepad: viveGamepad({ padX: 0.6, padY: -0.8 }),
            }),
        ]);

        expect(frame.left.profile).toBe('htc-vive');
        expect(frame.actions.move.x).toBeGreaterThan(0.4);
        expect(frame.actions.move.y).toBeLessThan(-0.5);
        expect(frame.left.touchpad.x).toBeCloseTo(0.6);
        expect(frame.left.touchpad.y).toBeCloseTo(-0.8);
    });

    it('uses Vive menu button 4 and grip button 1', () => {
        const actions = createInputActions();
        const frame = actions.update([
            source({
                handedness: 'right',
                profiles: ['htc-vive'],
                gamepad: viveGamepad({ squeeze: true, menu: true, trigger: 1 }),
            }),
        ], { now: 10 });

        expect(frame.right.grab.pressed).toBe(true);
        expect(frame.right.menu.pressed).toBe(true);
        expect(frame.right.menu.justPressed).toBe(true);
        expect(frame.right.primaryButton.pressed).toBe(false);
        expect(frame.right.select.pressed).toBe(true);
    });
});

describe('edge-triggered buttons and snap-turn cooldown', () => {
    it('emits justPressed only on the rising edge', () => {
        const actions = createInputActions();
        const make = (pressed) => source({
            handedness: 'right',
            profiles: ['oculus-touch-v3'],
            gamepad: questGamepad({ trigger: pressed ? 1 : 0, squeeze: pressed }),
        });

        const first = actions.update([make(true)], { now: 0 });
        expect(first.right.select.justPressed).toBe(true);
        expect(first.right.grab.justPressed).toBe(true);

        const second = actions.update([make(true)], { now: 16 });
        expect(second.right.select.justPressed).toBe(false);
        expect(second.right.select.pressed).toBe(true);

        const third = actions.update([make(false)], { now: 32 });
        expect(third.right.select.justReleased).toBe(true);
        expect(third.right.grab.justReleased).toBe(true);
    });

    it('emits one snapDir per stick flick and honors cooldown', () => {
        const actions = createInputActions({
            deadzone: 0.15,
            snapThreshold: 0.7,
            snapCooldownMs: 280,
        });
        const right = (stickX) => source({
            handedness: 'right',
            profiles: ['meta-quest-touch-plus'],
            gamepad: questGamepad({ stickX, stickY: 0 }),
        });

        const flick = actions.update([right(0.95)], { now: 0, turnMode: 'snap' });
        expect(flick.actions.turn.snapDir).toBe(1);

        const held = actions.update([right(0.95)], { now: 40, turnMode: 'snap' });
        expect(held.actions.turn.snapDir).toBe(0);

        const recenter = actions.update([right(0)], { now: 80, turnMode: 'snap' });
        expect(recenter.actions.turn.snapDir).toBe(0);

        const tooSoon = actions.update([right(-0.95)], { now: 120, turnMode: 'snap' });
        expect(tooSoon.actions.turn.snapDir).toBe(0);

        actions.update([right(0)], { now: 200, turnMode: 'snap' });
        const afterCooldown = actions.update([right(-0.95)], { now: 300, turnMode: 'snap' });
        expect(afterCooldown.actions.turn.snapDir).toBe(-1);
    });

    it('reports analog turn.x and no snapDir in smooth-turn mode', () => {
        const actions = createInputActions({ deadzone: 0.1 });
        const frame = actions.update([
            source({
                handedness: 'right',
                profiles: ['oculus-touch-v3'],
                gamepad: questGamepad({ stickX: 0.8 }),
            }),
        ], { now: 0, turnMode: 'smooth' });

        expect(frame.actions.turn.snapDir).toBe(0);
        expect(frame.actions.turn.x).toBeGreaterThan(0.5);
    });
});
