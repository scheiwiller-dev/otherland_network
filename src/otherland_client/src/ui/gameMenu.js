import { viewerState } from '../runtime/sceneContext.js';
import { consumeKeepHudOnUnlock, markKeepHudOnUnlock, setUserIsInWorld } from './menuEvents.js';
import { animator } from '../world/animation.js';
import { avatarState, populateAvatarButtons } from '../avatars/avatar.js';
import { isTouchDevice } from '../world/movement.js';
import { keys } from '../input/keys.js';
import { hideWalkPrompt } from './guestEntry.js';
import { exitSceneEditor, isSceneEditorActive, refreshWorldEditButton } from '../editor/sceneEditor.js';

export let userIsInWorld = false;

/** Release pointer lock so chat can be typed without opening the pause menu. */
export function unlockPointerForChat() {
    markKeepHudOnUnlock();
    if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
        document.exitPointerLock();
    } else {
        consumeKeepHudOnUnlock();
    }
}

function syncWorldPresence(value) {
    userIsInWorld = value;
    setUserIsInWorld(value);
}

/** Enter 3D world HUD / mobile controls after pointer lock (or touch). */
export function enterViewer() {
    hideWalkPrompt();
    syncWorldPresence(true);
    document.getElementById('guiLayer').style.display = 'block';
    if (isTouchDevice) {
        document.getElementById('mobile-controls').style.display = 'block';
    }

    if (isTouchDevice && avatarState.selectedAvatarId !== null) {
        document.getElementById('jump-btn').style.display = 'block';
        document.getElementById('sprint-btn').style.display = 'block';
        document.getElementById('interact-btn').style.display = 'block';
    } else {
        document.getElementById('jump-btn').style.display = 'none';
        document.getElementById('sprint-btn').style.display = 'none';
        document.getElementById('interact-btn').style.display = 'none';
    }
    animator.start();
    refreshWorldEditButton();
}

/** Leave 3D world and show the in-game pause menu. */
export function leaveViewer() {
    hideWalkPrompt();
    const gameMenu = document.getElementById('game-menu');
    gameMenu.style.display = 'flex';
    keys.clear();
    const closeBtn = document.getElementById('close-btn');
    closeBtn.disabled = true;
    document.getElementById('guiLayer').style.display = 'none';
    const radar = document.getElementById('presence-radar');
    if (radar) {
        radar.classList.add('hidden');
        radar.style.display = 'none';
    }
    if (isTouchDevice) {
        document.getElementById('mobile-controls').style.display = 'none';
    }
    setTimeout(() => {
        closeBtn.disabled = false;
    }, 1250);
}

/** Escape key: show game menu / unlock pointer when not on main menu. */
export function escButtonPress() {
    if (isSceneEditorActive()) {
        import('../editor/sceneEditor.js').then(({ leaveEditMode }) => leaveEditMode());
        return;
    }
    const chatInput = document.getElementById('chat-input');
    if (chatInput && document.activeElement === chatInput) {
        chatInput.blur();
        keys.clear();
        return;
    }
    const mainMenu = document.getElementById('main-menu');
    const gameMenu = document.getElementById('game-menu');
    const isMainMenuVisible = mainMenu.style.display === 'flex';
    const isGameMenuVisible = gameMenu.style.display === 'flex';

    if (!isMainMenuVisible) {
        if (!isGameMenuVisible) {
            hideWalkPrompt();
            gameMenu.style.display = 'flex';
            if (!isTouchDevice) {
                viewerState.controls.unlock();
            } else {
                leaveViewer();
            }
            keys.clear();
        }
    }
}

function showPage(page, pages) {
    pages.forEach(p => p.classList.remove('active'));
    page.classList.add('active');
}

/** Pointer-lock, home/resume/settings/avatar pages, and HUD toggles. */
export function initGameMenu() {
    const guiLayer = document.getElementById('guiLayer');
    if (guiLayer && guiLayer.dataset.hudUnlockBound !== '1') {
        guiLayer.dataset.hudUnlockBound = '1';
        guiLayer.addEventListener('pointerdown', (event) => {
            const target = event.target;
            if (!(target instanceof Element)) return;
            if (!target.closest('#chat, #map, #friends-list-hud, #mobile-portal-btn, #portal-gun-chip, #portal-gun-fire, #interactionHint, button, input, select, a')) {
                return;
            }
            unlockPointerForChat();
        });
    }

    document.addEventListener('pointerlockchange', () => {
        if (!document.pointerLockElement) {
            if (isSceneEditorActive()) return;
            if (consumeKeepHudOnUnlock()) {
                return;
            }
            leaveViewer();
        } else {
            enterViewer();
        }
    });

    const mainPage = document.getElementById('main-page');
    const avatarPage = document.getElementById('avatar-page');
    const settingsPage = document.getElementById('settings-page');
    const pages = [mainPage, settingsPage, avatarPage].filter(Boolean);

    const homeBtn = document.getElementById('home-btn');
    if (homeBtn) {
        homeBtn.addEventListener('click', () => {
            document.getElementById('game-menu').style.display = 'none';
            document.getElementById('main-menu').style.display = 'flex';
            const guiLayer = document.getElementById('guiLayer');
            if (guiLayer) guiLayer.style.display = 'none';
            document.body?.classList.add('main-menu-open');
            document.getElementById('interactionHint')?.classList.remove('is-visible');
            import('./appTopbar.js').then(({ refreshAppTopbar }) => refreshAppTopbar()).catch(() => {});

            syncWorldPresence(false);
            animator.stop();
            import('../network/networkSession.js').then(({ leaveNetworkSession }) => leaveNetworkSession()).catch(() => {});

            if (!isTouchDevice) {
                viewerState.controls.unlock();
            }
            keys.clear();
            refreshWorldEditButton();
        });
    }

    const avatarBtn = document.getElementById('avatar-btn');
    if (avatarBtn) {
        avatarBtn.addEventListener('click', () => {
            populateAvatarButtons();
            showPage(avatarPage, pages);
            document.getElementById('interactionHint')?.classList.remove('is-visible');
        });
    }

    const backAvatarBtn = document.getElementById('back-avatar-btn');
    if (backAvatarBtn) {
        backAvatarBtn.addEventListener('click', () => showPage(mainPage, pages));
    }

    const settingsBtn = document.getElementById('game-settings-btn');
    if (settingsBtn) {
        settingsBtn.addEventListener('click', () => showPage(settingsPage, pages));
    }

    const backSettingsBtn = document.getElementById('back-settings-btn');
    if (backSettingsBtn) {
        backSettingsBtn.addEventListener('click', () => showPage(mainPage, pages));
    }

    const closeBtn = document.getElementById('close-btn');
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            const gameMenu = document.getElementById('game-menu');
            gameMenu.style.display = 'none';
            if (!isTouchDevice) {
                viewerState.controls.lock();
            } else {
                enterViewer();
            }
            viewerState.canvas.focus();
        });
    }

    const chatArea = document.getElementById('chat');
    const friendsList = document.getElementById('friends-list-hud');
    const mapArea = document.getElementById('map');
    const toggleChat = document.getElementById('toggle-chat');
    const toggleFriends = document.getElementById('toggle-friends');
    const toggleMap = document.getElementById('toggle-map');

    if (toggleChat && chatArea) {
        toggleChat.addEventListener('change', async () => {
            const { setChatPanelVisible } = await import('../social/chat.js');
            setChatPanelVisible(toggleChat.checked);
        });
    }

    if (toggleFriends && friendsList) {
        toggleFriends.addEventListener('change', () => {
            friendsList.style.display = toggleFriends.checked ? 'block' : 'none';
        });
    }

    if (toggleMap && mapArea) {
        toggleMap.addEventListener('change', () => {
            mapArea.style.display = toggleMap.checked ? 'block' : 'none';
        });
    }

    const toggleRadar = document.getElementById('toggle-radar');
    if (toggleRadar && toggleRadar.dataset.menuBound !== '1') {
        toggleRadar.dataset.menuBound = '1';
        toggleRadar.addEventListener('change', async () => {
            const { setRadarVisible } = await import('./presenceRadar.js');
            setRadarVisible(toggleRadar.checked);
        });
    }
}
