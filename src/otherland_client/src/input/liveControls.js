/**
 * Pointer-lock-friendly live HUD keys: Tab chat, comma/period minimap zoom.
 * Menus, settings, modals, and editor mode keep native Tab / typing behavior.
 */
import { eventKey, isTypingTarget, keys } from './keys.js';
import { zoomMinimap } from '../ui/minimap.js';
import { markKeepHudOnUnlock } from '../ui/menuEvents.js';

const MODAL_IDS = ['app-dialog-modal', 'locked-feature-modal', 'admin-claim-modal', 'portal-dialer'];

export function isModalOpen(doc = typeof document === 'undefined' ? null : document) {
    if (!doc) return false;
    if (MODAL_IDS.some((id) => {
        const node = doc.getElementById(id);
        return node && !node.classList.contains('hidden') && node.hidden !== true;
    })) {
        return true;
    }
    const dialogs = doc.querySelectorAll?.('[role="dialog"]') || [];
    for (const dialog of dialogs) {
        if (!dialog.classList.contains('hidden') && dialog.hidden !== true && dialog.style?.display !== 'none') {
            return true;
        }
    }
    return false;
}

export function isLiveHudActive(doc = typeof document === 'undefined' ? null : document) {
    if (!doc) return false;
    if (doc.body?.classList?.contains('editor-mode-active')) return false;
    if (doc.body?.classList?.contains('main-menu-open')) return false;
    const gui = doc.getElementById('guiLayer');
    if (!gui || gui.style.display === 'none') return false;
    const gameMenu = doc.getElementById('game-menu');
    if (gameMenu && gameMenu.style.display === 'flex') return false;
    const mainMenu = doc.getElementById('main-menu');
    if (mainMenu && mainMenu.style.display === 'flex') return false;
    if (isModalOpen(doc)) return false;
    return true;
}

export function shouldHandleLiveTab(event, doc = typeof document === 'undefined' ? null : document) {
    if (eventKey(event) !== 'tab') return false;
    if (!isLiveHudActive(doc)) return false;
    if (isTypingTarget(event?.target)) return false;
    return true;
}

export function shouldHandleMinimapZoom(event, doc = typeof document === 'undefined' ? null : document) {
    const key = eventKey(event);
    if (key !== ',' && key !== '.') return false;
    if (!isLiveHudActive(doc)) return false;
    if (isTypingTarget(event?.target)) return false;
    return true;
}

export function openChatFromKeyboard() {
    markKeepHudOnUnlock();
    if (typeof document !== 'undefined' && document.pointerLockElement && typeof document.exitPointerLock === 'function') {
        document.exitPointerLock();
    }
    const chat = typeof document === 'undefined' ? null : document.getElementById('chat');
    if (chat) {
        chat.style.display = 'block';
        chat.classList.remove('chat-collapsed');
        const toggle = document.getElementById('chat-toggle-btn');
        if (toggle) {
            toggle.textContent = 'Hide';
            toggle.setAttribute('aria-expanded', 'true');
        }
    }
    keys.clear();
    focusChatInput();
    import('../social/chat.js').then(({ setChatPanelVisible, setChatCollapsed }) => {
        setChatPanelVisible(true);
        setChatCollapsed(false);
        focusChatInput();
    }).catch(() => {});
}

export function focusChatInput() {
    const input = typeof document === 'undefined' ? null : document.getElementById('chat-input');
    if (!input || typeof input.focus !== 'function') return;
    input.focus();
    requestAnimationFrame(() => input.focus());
    setTimeout(() => input.focus(), 40);
}

export function blurChatInput() {
    const input = typeof document === 'undefined' ? null : document.getElementById('chat-input');
    if (input && typeof input.blur === 'function' && document.activeElement === input) {
        input.blur();
        keys.clear();
        return true;
    }
    return false;
}

export function isChatInputFocused(doc = typeof document === 'undefined' ? null : document) {
    const input = doc?.getElementById?.('chat-input');
    return Boolean(input && doc.activeElement === input);
}

export function initLiveControls() {
    if (typeof document === 'undefined' || document.documentElement.dataset.liveControlsBound === '1') return;
    document.documentElement.dataset.liveControlsBound = '1';
    document.addEventListener('keydown', (event) => {
        if (shouldHandleLiveTab(event)) {
            event.preventDefault();
            openChatFromKeyboard();
            return;
        }
        if (shouldHandleMinimapZoom(event)) {
            event.preventDefault();
            zoomMinimap(eventKey(event) === '.' ? 'in' : 'out');
        }
    });
}
