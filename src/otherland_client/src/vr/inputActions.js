/**
 * Semantic WebXR input actions.
 * Raw XRInputSource / Gamepad indices stay in this module so vrui.js never
 * hardcodes controller layouts.
 */

export const DEFAULT_DEADZONE = 0.15;
export const DEFAULT_SNAP_THRESHOLD = 0.7;
export const DEFAULT_SNAP_COOLDOWN_MS = 280;
export const TRIGGER_PRESS_THRESHOLD = 0.85;

export const QUEST_PROFILES = [
    'meta-quest-touch-plus',
    'meta-quest-touch-pro',
    'oculus-touch-v3',
    'oculus-touch-v2',
    'oculus-touch',
];

export const VIVE_PROFILES = [
    'htc-vive',
    'htc-vive-focus-3',
    'htc-vive-cosmos',
];

/** xr-standard / Meta Quest Touch: thumbstick locomotion on axes 2,3. */
export const XR_STANDARD_MAPPING = Object.freeze({
    id: 'xr-standard',
    triggerButton: 0,
    squeezeButton: 1,
    touchpadButton: 2,
    thumbstickButton: 3,
    primaryButton: 4,
    secondaryButton: 5,
    menuButton: 7,
    locomotionAxes: Object.freeze([2, 3]),
    touchpadAxes: Object.freeze([0, 1]),
    thumbstickAxes: Object.freeze([2, 3]),
});

/**
 * HTC Vive wand fallback. Touchpad axes [0,1] drive locomotion; menu is
 * button 4 (Quest uses 4 as A/X). Grip stays on squeeze button 1.
 */
export const HTC_VIVE_MAPPING = Object.freeze({
    id: 'htc-vive',
    triggerButton: 0,
    squeezeButton: 1,
    touchpadButton: 2,
    thumbstickButton: null,
    primaryButton: null,
    secondaryButton: null,
    menuButton: 4,
    locomotionAxes: Object.freeze([0, 1]),
    touchpadAxes: Object.freeze([0, 1]),
    thumbstickAxes: Object.freeze([0, 1]),
});

export function detectControllerProfile(profiles = []) {
    const list = Array.isArray(profiles) ? profiles.map((value) => String(value).toLowerCase()) : [];
    if (list.some((id) => VIVE_PROFILES.includes(id) || id.includes('htc-vive'))) {
        return 'htc-vive';
    }
    if (list.some((id) => QUEST_PROFILES.includes(id) || id.includes('oculus-touch') || id.includes('meta-quest-touch'))) {
        return 'xr-standard';
    }
    if (list.includes('xr-standard')) {
        return 'xr-standard';
    }
    return 'xr-standard';
}

export function getProfileMapping(profileId) {
    return profileId === 'htc-vive' ? HTC_VIVE_MAPPING : XR_STANDARD_MAPPING;
}

export function applyRadialDeadzone(x, y, deadzone = DEFAULT_DEADZONE) {
    const mag = Math.hypot(x, y);
    if (mag < deadzone || mag === 0) {
        return { x: 0, y: 0 };
    }
    const scaled = Math.min(1, (mag - deadzone) / (1 - deadzone));
    return {
        x: (x / mag) * scaled,
        y: (y / mag) * scaled,
    };
}

function emptyButton() {
    return { pressed: false, justPressed: false, justReleased: false, value: 0 };
}

function emptyHand() {
    return {
        connected: false,
        handedness: 'none',
        profile: 'xr-standard',
        mapping: XR_STANDARD_MAPPING,
        move: { x: 0, y: 0 },
        turn: { x: 0, snapDir: 0 },
        select: emptyButton(),
        grab: emptyButton(),
        menu: { ...emptyButton(), toggled: false },
        primaryButton: emptyButton(),
        secondaryButton: emptyButton(),
        thumbstick: { x: 0, y: 0, pressed: false },
        touchpad: { x: 0, y: 0, pressed: false, touched: false },
    };
}

function readButton(gamepad, index) {
    if (index == null || !gamepad?.buttons || index >= gamepad.buttons.length) {
        return { pressed: false, value: 0, touched: false };
    }
    const button = gamepad.buttons[index] || {};
    const value = Number(button.value) || 0;
    const pressed = Boolean(button.pressed) || value >= TRIGGER_PRESS_THRESHOLD;
    return {
        pressed,
        value,
        touched: Boolean(button.touched) || pressed,
    };
}

function readAxis(gamepad, index) {
    if (index == null || !gamepad?.axes || index >= gamepad.axes.length) {
        return 0;
    }
    return Number(gamepad.axes[index]) || 0;
}

function edgeState(currentPressed, previousPressed, value = currentPressed ? 1 : 0) {
    return {
        pressed: currentPressed,
        justPressed: currentPressed && !previousPressed,
        justReleased: !currentPressed && previousPressed,
        value,
    };
}

function locomotionAxesFor(mapping, gamepad) {
    const [xIndex, yIndex] = mapping.locomotionAxes;
    if (gamepad?.axes && gamepad.axes.length > Math.max(xIndex, yIndex)) {
        return mapping.locomotionAxes;
    }
    // Quest / xr-standard without thumbstick axes: fall back to the first pair.
    if (mapping.id !== 'htc-vive' && gamepad?.axes && gamepad.axes.length >= 2) {
        return mapping.touchpadAxes;
    }
    return mapping.locomotionAxes;
}

function sampleHand(inputSource, previousHand, options) {
    const hand = emptyHand();
    if (!inputSource) {
        return hand;
    }

    const profile = detectControllerProfile(inputSource.profiles);
    const mapping = getProfileMapping(profile);
    const gamepad = inputSource.gamepad;
    const deadzone = options.deadzone ?? DEFAULT_DEADZONE;
    const snapThreshold = options.snapThreshold ?? DEFAULT_SNAP_THRESHOLD;
    const snapCooldownMs = options.snapCooldownMs ?? DEFAULT_SNAP_COOLDOWN_MS;
    const turnMode = options.turnMode === 'smooth' ? 'smooth' : 'snap';
    const now = options.now ?? 0;
    const handedness = inputSource.handedness === 'left' || inputSource.handedness === 'right'
        ? inputSource.handedness
        : 'none';

    hand.connected = Boolean(gamepad);
    hand.handedness = handedness;
    hand.profile = profile;
    hand.mapping = mapping;

    if (!gamepad) {
        return hand;
    }

    const trigger = readButton(gamepad, mapping.triggerButton);
    const squeeze = readButton(gamepad, mapping.squeezeButton);
    const primary = readButton(gamepad, mapping.primaryButton);
    const secondary = readButton(gamepad, mapping.secondaryButton);
    const menuButton = readButton(gamepad, mapping.menuButton);
    const touchpadButton = readButton(gamepad, mapping.touchpadButton);
    const thumbstickButton = readButton(gamepad, mapping.thumbstickButton);

    const prev = previousHand || emptyHand();
    hand.select = edgeState(trigger.pressed, prev.select.pressed, trigger.value);
    hand.grab = edgeState(squeeze.pressed, prev.grab.pressed, squeeze.value);
    hand.primaryButton = edgeState(primary.pressed, prev.primaryButton.pressed, primary.value);
    hand.secondaryButton = edgeState(secondary.pressed, prev.secondaryButton.pressed, secondary.value);

    const menuExposed = mapping.menuButton != null && gamepad.buttons.length > mapping.menuButton;
    const resolvedMenuPressed = menuExposed
        ? menuButton.pressed
        : Boolean(mapping.secondaryButton != null && secondary.pressed);
    const menuEdge = edgeState(resolvedMenuPressed, prev.menu.pressed, resolvedMenuPressed ? 1 : 0);
    hand.menu = {
        ...menuEdge,
        toggled: menuEdge.justPressed ? !prev.menu.toggled : Boolean(prev.menu.toggled),
    };

    const [locoX, locoY] = locomotionAxesFor(mapping, gamepad);
    const rawX = readAxis(gamepad, locoX);
    const rawY = readAxis(gamepad, locoY);
    const filtered = applyRadialDeadzone(rawX, rawY, deadzone);

    const [touchX, touchY] = mapping.touchpadAxes;
    const [stickX, stickY] = mapping.thumbstickAxes;
    hand.touchpad = {
        x: readAxis(gamepad, touchX),
        y: readAxis(gamepad, touchY),
        pressed: touchpadButton.pressed,
        touched: touchpadButton.touched,
    };
    hand.thumbstick = {
        x: mapping.id === 'htc-vive' ? filtered.x : readAxis(gamepad, stickX),
        y: mapping.id === 'htc-vive' ? filtered.y : readAxis(gamepad, stickY),
        pressed: thumbstickButton.pressed,
    };

    if (handedness === 'left') {
        hand.move = filtered;
        hand.turn = { x: 0, snapDir: 0 };
    } else if (handedness === 'right') {
        hand.move = { x: 0, y: 0 };
        const turnX = filtered.x;
        let snapDir = 0;
        if (turnMode === 'snap') {
            const previousTurnX = prev.turn?.x || 0;
            const lastSnapAt = prev.lastSnapAt;
            const crossed = Math.abs(turnX) >= snapThreshold && Math.abs(previousTurnX) < snapThreshold;
            const cooled = lastSnapAt == null || now - lastSnapAt >= snapCooldownMs;
            if (crossed && cooled) {
                snapDir = turnX > 0 ? 1 : -1;
            }
        }
        const turnY = turnMode === 'smooth' || Math.abs(filtered.y) >= deadzone ? filtered.y : 0;
        hand.turn = {
            x: turnMode === 'smooth' ? turnX : (Math.abs(turnX) >= deadzone ? turnX : 0),
            y: turnY,
            snapDir,
        };
        hand.lastSnapAt = snapDir !== 0 ? now : (prev.lastSnapAt ?? null);
    } else {
        hand.move = filtered;
        hand.turn = { x: filtered.x, snapDir: 0 };
    }

    return hand;
}

function combineActions(left, right) {
    return {
        move: { ...left.move },
        turn: { ...right.turn },
        select: {
            left: left.select,
            right: right.select,
            pressed: left.select.pressed || right.select.pressed,
            justPressed: left.select.justPressed || right.select.justPressed,
            justReleased: left.select.justReleased || right.select.justReleased,
        },
        grab: {
            left: left.grab,
            right: right.grab,
            pressed: left.grab.pressed || right.grab.pressed,
            justPressed: left.grab.justPressed || right.grab.justPressed,
            justReleased: left.grab.justReleased || right.grab.justReleased,
        },
        menu: {
            pressed: left.menu.pressed || right.menu.pressed,
            justPressed: left.menu.justPressed || right.menu.justPressed,
            justReleased: left.menu.justReleased || right.menu.justReleased,
            toggled: Boolean(left.menu.toggled || right.menu.toggled),
        },
        primaryButton: {
            left: left.primaryButton,
            right: right.primaryButton,
        },
        secondaryButton: {
            left: left.secondaryButton,
            right: right.secondaryButton,
        },
    };
}

export function createInputActions(initialOptions = {}) {
    let previous = {
        left: emptyHand(),
        right: emptyHand(),
        none: emptyHand(),
    };

    function reset() {
        previous = {
            left: emptyHand(),
            right: emptyHand(),
            none: emptyHand(),
        };
    }

    function update(inputSources = [], options = {}) {
        const merged = { ...initialOptions, ...options };
        const hands = {
            left: emptyHand(),
            right: emptyHand(),
            none: emptyHand(),
        };

        for (const source of inputSources) {
            if (!source) continue;
            const handedness = source.handedness === 'left' || source.handedness === 'right'
                ? source.handedness
                : 'none';
            hands[handedness] = sampleHand(source, previous[handedness], merged);
        }

        previous = {
            left: hands.left,
            right: hands.right,
            none: hands.none,
        };

        return {
            left: hands.left,
            right: hands.right,
            none: hands.none,
            actions: combineActions(hands.left, hands.right),
        };
    }

    return { update, reset };
}

export function snapshotHandForDebug(hand) {
    return {
        connected: Boolean(hand?.connected),
        trigger: {
            value: hand?.select?.value || 0,
            pressed: Boolean(hand?.select?.pressed),
        },
        grip: { pressed: Boolean(hand?.grab?.pressed) },
        touchpad: {
            touched: Boolean(hand?.touchpad?.touched),
            pressed: Boolean(hand?.touchpad?.pressed),
            x: hand?.touchpad?.x || 0,
            y: hand?.touchpad?.y || 0,
        },
        thumbstick: {
            x: hand?.thumbstick?.x || 0,
            y: hand?.thumbstick?.y || 0,
            pressed: Boolean(hand?.thumbstick?.pressed),
        },
        menu: { pressed: Boolean(hand?.menu?.pressed) },
        system: { pressed: false },
        primaryButton: { pressed: Boolean(hand?.primaryButton?.pressed) },
        secondaryButton: { pressed: Boolean(hand?.secondaryButton?.pressed) },
        profile: hand?.profile || 'xr-standard',
    };
}
