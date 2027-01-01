import { createLogger } from '../utils/logger.js';

const log = createLogger('ui/guestEntry');

const SIGN_IN_LEAD = 'Building connected virtual realms on the Internet Computer to create a shared environment for humans and digital lifeforms.';

function isAnonymous(identity) {
    return !identity
        || typeof identity.getPrincipal !== 'function'
        || identity.getPrincipal().isAnonymous();
}

/**
 * First load stays on the start screen. TreeHouse opens only after the user
 * chooses it from Home. Invite links (`?peerId=`) also stay on this path.
 */
export function shouldAutoEnterTreehouse(_identity, _search = '') {
    return false;
}

/**
 * Anonymous visitors see Guest / Login. Signed-in sessions skip this screen.
 */
export function shouldPresentSignInScreen(identity, _search = '') {
    return isAnonymous(identity);
}

/** Reveal the login buttons. Inline display wins over the first-paint hidden class. */
export function showSignInScreen() {
    const start = document.getElementById('start-screen');
    if (!start) return;
    start.classList.remove('hidden');
    start.style.display = 'flex';
    const lead = start.querySelector('h3');
    if (lead) lead.textContent = SIGN_IN_LEAD;
    for (const id of ['connect-ii-btn', 'continue-guest-btn']) {
        const button = document.getElementById(id);
        if (button) button.style.display = '';
    }
}

/**
 * Return whether show walk prompt.
 * @param {number} win
 * @returns {boolean}
 */
export function shouldShowWalkPrompt(win = globalThis.window) {
    return !win || !('ontouchstart' in win);
}

/**
 * Walk prompt text.
 * @param {string} nodeType
 * @param {string} worldName
 * @returns {string}
 */
export function walkPromptText(nodeType, worldName = '') {
    if (nodeType === 2 || nodeType === 3) {
        return worldName ? `Click to look around ${worldName}` : 'Click to look around';
    }
    return 'Click to look around your TreeHouse';
}

/**
 * Show walk prompt.
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function showWalkPrompt() {
    const prompt = document.getElementById('walk-prompt');
    if (!prompt) return;
    import('../runtime/nodeState.js').then(({ nodeSettings }) => {
        const match = (nodeSettings.availableNodes || []).find((node) => node.canisterId === nodeSettings.nodeId);
        const name = match?.title || nodeSettings.nodeTitle || '';
        prompt.textContent = walkPromptText(nodeSettings.nodeType, name);
        prompt.classList.remove('hidden');
    }).catch(() => {
        prompt.classList.remove('hidden');
    });
}

/**
 * Hide walk prompt.
 * @returns {void}
 * Side effect: Touches the DOM.
 */
export function hideWalkPrompt() {
    const prompt = document.getElementById('walk-prompt');
    if (prompt) prompt.classList.add('hidden');
}

/** Click the hint or the world to request pointer lock. Menus do not steal the click. */
export function initWalkPrompt(lockPointer) {
    const request = async () => {
        hideWalkPrompt();
        try {
            await lockPointer();
        } catch (error) {
            log.warn('Pointer lock was not granted', error);
            showWalkPrompt();
        }
    };

    const prompt = document.getElementById('walk-prompt');
    if (prompt && prompt.dataset.bound !== 'true') {
        prompt.dataset.bound = 'true';
        prompt.addEventListener('click', request);
    }

    const canvas = document.getElementById('canvas');
    if (canvas && canvas.dataset.walkBound !== 'true') {
        canvas.dataset.walkBound = 'true';
        canvas.addEventListener('click', () => {
            if (document.pointerLockElement) return;
            const mainMenu = document.getElementById('main-menu');
            const gameMenu = document.getElementById('game-menu');
            if (mainMenu && mainMenu.style.display === 'flex') return;
            if (gameMenu && gameMenu.style.display === 'flex') return;
            if (document.body?.classList.contains('editor-mode-active')) return;
            const editorHud = document.getElementById('scene-editor-hud');
            if (editorHud && !editorHud.classList.contains('hidden') && editorHud.style.display !== 'none') return;
            request();
        });
    }
}
