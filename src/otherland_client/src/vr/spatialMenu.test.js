import { describe, expect, it } from 'vitest';
import { loadLocomotionSettings } from './locomotion.js';
import { hitRegionAt, uvToPixel } from './panelRenderer.js';
import { createSpatialMenu } from './spatialMenu.js';

function memoryStorage(initial = {}) {
    const data = { ...initial };
    return {
        getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
        setItem(key, value) { data[key] = String(value); },
    };
}

function fakeRenderer() {
    let hitRegions = [];
    let hoverId = null;
    return {
        width: 1024,
        height: 680,
        group: { visible: false, position: { set() {} }, lookAt() {}, rotateY() {} },
        mesh: {},
        draw(layout) {
            hitRegions = layout.hitRegions || [];
            this.layout = layout;
            return hitRegions;
        },
        hitTest(uv) {
            return hitRegionAt(uv, hitRegions, { width: 1024, height: 680 });
        },
        setHover(id) { hoverId = id; },
        setVisible(visible) { this.group.visible = Boolean(visible); },
        dispose() {},
        getHoverId() { return hoverId; },
        getHitRegions() { return hitRegions; },
    };
}

function snapshot(overrides = {}) {
    return {
        nodeType: 0,
        nodeId: 'TreeHouse',
        availableNodes: ['aaaaa-node'],
        ownedNodes: [],
        libraryEntries: [
            { id: 'oak', name: 'Oak', folder: 'Trees' },
            { id: 'rock', name: 'Rock', folder: 'Props' },
            { id: 'fern', name: 'Fern', folder: 'Trees' },
        ],
        libraryFolders: ['Props', 'Trees'],
        storageLabel: '3 items · 1.2 MB stored locally',
        khets: [
            { khetId: 'k1', khetType: 'SceneObject' },
            { khetId: 'k2', khetType: 'MobileObject' },
        ],
        environment: { skyPreset: 'day', fogEnabled: false },
        locomotion: { turnMode: 'snap', snapTurnDegrees: 30, teleportEnabled: false },
        username: 'Guest',
        principal: 'Not signed in',
        isGuest: true,
        friends: { count: 0, names: [] },
        chatMessages: ['Ada: Hello from the node'],
        editor: { active: false, canUndo: false, canRedo: true, selectedKhetId: null, gridVisible: true, canEdit: true },
        ...overrides,
    };
}

async function openMenu(overrides = {}) {
    const renderer = fakeRenderer();
    const storage = overrides.storage || memoryStorage();
    const menu = createSpatialMenu({
        headless: true,
        renderer,
        storage,
        dataSource: { snapshot: async () => snapshot(overrides.snapshot) },
        actions: {
            editorState: async () => snapshot(overrides.snapshot).editor,
            saveLocomotion: undefined,
            ...(overrides.actions || {}),
        },
        onLocomotionChange: overrides.onLocomotionChange,
    });
    await menu.open();
    return { menu, renderer, storage };
}

function uvForRegion(region) {
    const cx = region.rect.x + region.rect.w / 2;
    const cy = region.rect.y + region.rect.h / 2;
    return { x: cx / 1024, y: 1 - cy / 680 };
}

describe('spatial VR menu', () => {
    it('switches tabs and rebuilds hit regions for the active page', async () => {
        const { menu } = await openMenu();
        expect(menu.getState().tab).toBe('nodes');
        menu.setTab('library');
        expect(menu.getState().tab).toBe('library');
        const ids = menu.getState().layout.hitRegions.map((region) => region.id);
        expect(ids).toContain('library');
        expect(ids).toContain('place-library');
        expect(ids.some((id) => id.startsWith('lib:'))).toBe(true);

        menu.setTab('settings');
        expect(menu.getState().layout.buttons.map((button) => button.id)).toContain('turn-smooth');
        menu.setTab('environment');
        expect(menu.getState().layout.buttons.map((button) => button.label)).toEqual(
            expect.arrayContaining(['Day', 'Sunset', 'Night', 'Starfield', 'Neon']),
        );
        menu.setTab('chat');
        expect(menu.getState().layout.buttons.map((button) => button.label)).toEqual(
            expect.arrayContaining(['Hello!', 'On my way']),
        );
        expect(menu.getState().layout.lines.map((line) => line.text).join(' ')).toMatch(/Ada: Hello/);
    });

    it('maps UV coordinates onto hit regions and dispatches clicks', async () => {
        const clicks = [];
        const { menu } = await openMenu({
            actions: {
                enterTreeHouse: async () => { clicks.push('treehouse'); },
            },
        });
        const region = menu.getState().layout.hitRegions.find((entry) => entry.id === 'enter-treehouse');
        const uv = uvForRegion(region);
        expect(uvToPixel(uv).x).toBeGreaterThan(region.rect.x);
        const hovered = menu.handlePointer({ uv, selectJustPressed: false });
        expect(hovered.id).toBe('enter-treehouse');
        menu.handlePointer({ uv, selectJustPressed: true });
        await Promise.resolve();
        expect(clicks).toEqual(['treehouse']);
    });

    it('keeps locked button labels and shows an in-panel notice instead of running the action', async () => {
        const { menu } = await openMenu();
        menu.setTab('nodes');
        const locked = menu.getState().layout.buttons.find((button) => button.id === 'create-node');
        expect(locked.label).toBe('Create new Node');
        expect(locked.disabled).toBe(true);
        menu.handlePointer({ uv: uvForRegion(locked), selectJustPressed: true });
        const notice = menu.getState().notice;
        expect(notice.title).toBe('Create new Node');
        expect(notice.message).toMatch(/Internet Identity/);
        expect(menu.getState().layout.notice.message).toMatch(/cycles|TreeHouse/);

        const settings = menu.getState().layout.buttons.find((button) => button.id === 'treehouse-settings');
        expect(settings.disabled).toBe(false);
        menu.handlePointer({ uv: uvForRegion(settings), selectJustPressed: true });
        await Promise.resolve();
        expect(menu.getState().tab).toBe('environment');
    });

    it('clamps list scroll offsets and exposes a scrollable hit region', async () => {
        const many = Array.from({ length: 20 }, (_, index) => ({
            id: `item-${index}`,
            name: `Item ${index}`,
            folder: 'Trees',
        }));
        const { menu } = await openMenu({ snapshot: { libraryEntries: many, libraryFolders: ['Trees'] } });
        menu.setTab('library');
        const list = menu.getState().layout.list;
        expect(list.contentHeight).toBeGreaterThan(list.rect.h);
        menu.handlePointer({
            uv: uvForRegion({ rect: list.rect }),
            selectJustPressed: false,
        });
        expect(menu.applyScroll(10_000)).toBe(list.contentHeight - list.rect.h);
        expect(menu.applyScroll(-10_000)).toBe(0);
        expect(menu.getState().layout.hitRegions.some((region) => region.scrollable)).toBe(true);
    });

    it('persists VR locomotion setting toggles through locomotion.js', async () => {
        const storage = memoryStorage();
        const changes = [];
        const { menu } = await openMenu({
            storage,
            onLocomotionChange: (settings) => changes.push(settings),
        });
        menu.setTab('settings');
        const smooth = menu.getState().layout.buttons.find((button) => button.id === 'turn-smooth');
        menu.handlePointer({ uv: uvForRegion(smooth), selectJustPressed: true });
        await Promise.resolve();
        expect(loadLocomotionSettings(storage).turnMode).toBe('smooth');

        const snap45 = menu.getState().layout.buttons.find((button) => button.id === 'snap-45');
        menu.handlePointer({ uv: uvForRegion(snap45), selectJustPressed: true });
        await Promise.resolve();
        expect(loadLocomotionSettings(storage).snapTurnDegrees).toBe(45);

        const teleport = menu.getState().layout.buttons.find((button) => button.id === 'teleport-toggle');
        menu.handlePointer({ uv: uvForRegion(teleport), selectJustPressed: true });
        await Promise.resolve();
        expect(loadLocomotionSettings(storage).teleportEnabled).toBe(true);
        expect(changes.at(-1).teleportEnabled).toBe(true);
    });
});
