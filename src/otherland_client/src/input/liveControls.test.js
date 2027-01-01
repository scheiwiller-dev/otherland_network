import { describe, expect, it } from 'vitest';
import {
    isLiveHudActive,
    shouldHandleLiveTab,
    shouldHandleMinimapZoom,
} from './liveControls.js';

function fakeDoc({
    guiDisplay = 'block',
    gameMenuDisplay = 'none',
    mainMenuDisplay = 'none',
    editor = false,
    mainMenuOpen = false,
    modalHidden = true,
} = {}) {
    const nodes = {
        guiLayer: { style: { display: guiDisplay } },
        'game-menu': { style: { display: gameMenuDisplay } },
        'main-menu': { style: { display: mainMenuDisplay } },
        'app-dialog-modal': { classList: { contains: (name) => name === 'hidden' && modalHidden }, hidden: modalHidden },
        'locked-feature-modal': { classList: { contains: () => true }, hidden: true },
        'admin-claim-modal': { classList: { contains: () => true }, hidden: true },
    };
    return {
        body: {
            classList: {
                contains(name) {
                    if (name === 'editor-mode-active') return editor;
                    if (name === 'main-menu-open') return mainMenuOpen;
                    return false;
                },
            },
        },
        getElementById(id) { return nodes[id] || null; },
        querySelectorAll() { return []; },
    };
}

describe('live pointer-lock keyboard routing', () => {
    it('lets Tab open chat only while the live HUD is active', () => {
        const live = fakeDoc();
        expect(isLiveHudActive(live)).toBe(true);
        expect(shouldHandleLiveTab({ key: 'Tab', target: { tagName: 'CANVAS' } }, live)).toBe(true);
        expect(shouldHandleLiveTab({ key: undefined, target: { tagName: 'CANVAS' } }, live)).toBe(false);
    });

    it('does not hijack Tab in menus, editor, settings, or modals', () => {
        expect(shouldHandleLiveTab({ key: 'Tab' }, fakeDoc({ guiDisplay: 'none' }))).toBe(false);
        expect(shouldHandleLiveTab({ key: 'Tab' }, fakeDoc({ gameMenuDisplay: 'flex' }))).toBe(false);
        expect(shouldHandleLiveTab({ key: 'Tab' }, fakeDoc({ editor: true }))).toBe(false);
        expect(shouldHandleLiveTab({ key: 'Tab' }, fakeDoc({ mainMenuDisplay: 'flex' }))).toBe(false);
        expect(shouldHandleLiveTab({ key: 'Tab' }, fakeDoc({ modalHidden: false }))).toBe(false);
        expect(shouldHandleLiveTab({
            key: 'Tab',
            target: { tagName: 'INPUT', id: 'settings-name' },
        }, fakeDoc())).toBe(false);
        expect(shouldHandleLiveTab({
            key: 'Tab',
            target: { tagName: 'INPUT', id: 'chat-input' },
        }, fakeDoc())).toBe(false);
    });

    it('zooms the minimap with comma and period only in live play', () => {
        const live = fakeDoc();
        expect(shouldHandleMinimapZoom({ key: ',', target: { tagName: 'CANVAS' } }, live)).toBe(true);
        expect(shouldHandleMinimapZoom({ key: '.', target: { tagName: 'CANVAS' } }, live)).toBe(true);
        expect(shouldHandleMinimapZoom({ key: '.', target: { tagName: 'INPUT' } }, live)).toBe(false);
        expect(shouldHandleMinimapZoom({ key: '.', target: { tagName: 'CANVAS' } }, fakeDoc({ editor: true }))).toBe(false);
        expect(shouldHandleMinimapZoom({ key: undefined }, live)).toBe(false);
    });
});
