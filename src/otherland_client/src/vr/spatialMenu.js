/**
 * World-anchored spatial VR menu. Opens ~1.4m in front of the headset,
 * stays put while open, and re-centers the next time it is toggled on.
 */
import * as THREE from 'three';
import { lockedFeatureCopy } from '../ui/lockedFeature.js';
import { nodeSettings, NODE_TYPE } from '../runtime/nodeState.js';
import { user } from '../runtime/userState.js';
import { viewerState } from '../runtime/sceneContext.js';
import { khetController } from '../khet/controller.js';
import {
    persistAndApplyEnvironment,
    DEFAULT_ENVIRONMENT,
    normalizeEnvironmentSettings,
} from '../runtime/environment.js';
import { loadTreehouseEnvironment } from '../storage/treehouseStore.js';
import { listLibraryEntries, getLibraryStorageStats } from '../library/store.js';
import {
    LIBRARY_ALL_FOLDERS,
    filterLibraryEntries,
    formatStorageUsage,
    listLibraryFolders,
} from '../library/model.js';
import {
    loadLocomotionSettings,
    saveLocomotionSettings,
} from './locomotion.js';
import {
    clampScrollOffset,
    createPanelRenderer,
    hitRegionAt,
    PANEL_LOGICAL_HEIGHT,
    PANEL_LOGICAL_WIDTH,
    pointInRect,
    uvToPixel,
} from './panelRenderer.js';

export const SPATIAL_MENU_TABS = [
    { id: 'nodes', label: 'Nodes' },
    { id: 'library', label: 'Library' },
    { id: 'scene', label: 'Scene' },
    { id: 'environment', label: 'Environment' },
    { id: 'chat', label: 'Chat' },
    { id: 'settings', label: 'Settings' },
    { id: 'profile', label: 'Profile' },
];

export const VR_CHAT_PHRASES = ['Hello!', 'On my way', 'Need help', 'Nice build', 'Goodbye'];

export const MENU_OPEN_DISTANCE = 1.4;
const LIST_ROW_HEIGHT = 42;
const SCROLL_SPEED = 420;

function defaultDataSource() {
    return {
        async snapshot() {
            let libraryEntries = [];
            let storageLabel = 'Library storage unavailable';
            try {
                libraryEntries = await listLibraryEntries();
                storageLabel = formatStorageUsage(await getLibraryStorageStats());
            } catch {
                libraryEntries = [];
            }
            const env = normalizeEnvironmentSettings({
                ...DEFAULT_ENVIRONMENT,
                ...loadTreehouseEnvironment(),
            });
            const khets = Object.values(khetController.khets || {});
            const principal = user.getUserPrincipal();
            return {
                nodeType: nodeSettings.nodeType,
                nodeId: nodeSettings.nodeId || 'TreeHouse',
                availableNodes: nodeSettings.availableNodes || [],
                ownedNodes: nodeSettings.userOwnedNodes || [],
                libraryEntries,
                libraryFolders: listLibraryFolders(libraryEntries),
                storageLabel,
                khets,
                environment: env,
                locomotion: loadLocomotionSettings(),
                username: user.getUserName() || (principal ? 'Signed in' : 'Guest'),
                principal: principal || 'Not signed in',
                isGuest: !principal,
                friends: readFriendsSummary(),
                chatMessages: readRecentChat(),
            };
        },
    };
}

function readRecentChat() {
    if (typeof document === 'undefined') return [];
    const lines = [...document.querySelectorAll('#chat-messages .chat-line, #chat-messages .chat-system')]
        .map((el) => (el.textContent || '').trim())
        .filter(Boolean);
    return lines.slice(-6);
}

function readFriendsSummary() {
    if (typeof document === 'undefined') return { count: 0, names: [] };
    const root = document.getElementById('friends-list');
    if (!root) return { count: 0, names: [] };
    const names = [...root.querySelectorAll('p, span, div')]
        .map((el) => (el.textContent || '').trim())
        .filter(Boolean)
        .slice(0, 6);
    return { count: names.length, names };
}

function defaultActions() {
    return {
        async sendChatPhrase(text) {
            const { chat } = await import('../social/chat.js');
            return chat.sendMessage(text);
        },
        async enterTreeHouse() {
            const { enterWorld } = await import('../ui/treehouseControls.js');
            if (nodeSettings.nodeType !== NODE_TYPE.OWN_TREEHOUSE) {
                await nodeSettings.changeNode({ type: NODE_TYPE.OWN_TREEHOUSE, id: 'TreeHouse' });
            }
            await enterWorld({ lockPointer: false });
        },
        async enterGuest() {
            return this.enterTreeHouse();
        },
        async enterNode(nodeId) {
            const { enterWorld } = await import('../ui/treehouseControls.js');
            const owned = (nodeSettings.userOwnedNodes || []).includes(nodeId);
            await nodeSettings.changeNode({
                type: owned ? NODE_TYPE.OWN_NODE : NODE_TYPE.OTHER_NODE,
                id: nodeId,
            });
            await enterWorld({ lockPointer: false });
        },
        async refreshNodes() {
            const { refreshNodeList } = await import('../nodes/nodeManager.js');
            await refreshNodeList();
        },
        async placeLibraryItem(id) {
            const { placeLibraryResource } = await import('../ui/libraryPlace.js');
            return placeLibraryResource(id);
        },
        async setEditMode(enabled) {
            const editor = await import('../editor/sceneEditor.js');
            if (enabled) return false;
            await editor.leaveEditMode();
            return true;
        },
        async undo() {
            const editor = await import('../editor/sceneEditor.js');
            editor.undoSceneEdit();
        },
        async redo() {
            const editor = await import('../editor/sceneEditor.js');
            editor.redoSceneEdit();
        },
        async selectKhet(khetId) {
            const editor = await import('../editor/sceneEditor.js');
            if (!editor.isSceneEditorActive()) return false;
            return editor.selectKhetById(khetId);
        },
        async focusSelected() {
            const editor = await import('../editor/sceneEditor.js');
            return editor.focusSelectedKhet();
        },
        async deleteSelected() {
            const editor = await import('../editor/sceneEditor.js');
            return editor.deleteSelectedKhet({ confirm: false });
        },
        async editorState() {
            const editor = await import('../editor/sceneEditor.js');
            return {
                active: editor.isSceneEditorActive(),
                canUndo: editor.canUndoSceneEdit(),
                canRedo: editor.canRedoSceneEdit(),
                selectedKhetId: editor.getSelectedKhetId(),
                gridVisible: editor.isSceneEditorGridVisible(),
                canEdit: editor.canUseSceneEditor(),
            };
        },
        setSkyPreset(preset) {
            const current = normalizeEnvironmentSettings({
                ...DEFAULT_ENVIRONMENT,
                ...loadTreehouseEnvironment(),
            });
            return persistAndApplyEnvironment({ ...current, skyPreset: preset });
        },
        setFogEnabled(enabled) {
            const current = normalizeEnvironmentSettings({
                ...DEFAULT_ENVIRONMENT,
                ...loadTreehouseEnvironment(),
            });
            return persistAndApplyEnvironment({ ...current, fogEnabled: Boolean(enabled) });
        },
        setGridVisible(visible) {
            return import('../editor/sceneEditor.js').then((editor) => {
                editor.setSceneEditorGridVisible(visible);
            });
        },
        saveLocomotion(settings, storage) {
            return saveLocomotionSettings(settings, storage);
        },
        exitVR() {
            const session = viewerState.renderer?.xr?.getSession?.();
            if (session) session.end();
        },
        reload() {
            if (typeof location !== 'undefined' && typeof location.reload === 'function') {
                location.reload();
            }
        },
    };
}

function tabRects() {
    const tabs = [];
    const startX = 18;
    const y = 70;
    const w = 132;
    const h = 40;
    const gap = 6;
    SPATIAL_MENU_TABS.forEach((tab, index) => {
        tabs.push({
            ...tab,
            rect: { x: startX + index * (w + gap), y, w, h },
        });
    });
    return tabs;
}

function button(id, label, x, y, w, h, extra = {}) {
    return {
        id,
        label,
        rect: { x, y, w, h },
        disabled: Boolean(extra.disabled),
        active: Boolean(extra.active),
        lockedId: extra.lockedId || null,
        notice: extra.notice || null,
        onClick: extra.onClick || null,
        scrollable: Boolean(extra.scrollable),
    };
}

export function createSpatialMenu(options = {}) {
    const storage = options.storage;
    const dataSource = options.dataSource || defaultDataSource();
    const actions = { ...defaultActions(), ...(options.actions || {}) };
    const getHeadPose = options.getHeadPose || (() => ({
        position: { x: 0, y: 1.6, z: 0 },
        forward: { x: 0, y: 0, z: -1 },
    }));
    const scene = options.scene || viewerState.scene;
    const renderer = options.renderer || (options.headless ? null : createPanelRenderer());

    const state = {
        open: false,
        tab: 'nodes',
        hoverId: null,
        notice: null,
        snapshot: null,
        libraryQuery: '',
        libraryFolder: LIBRARY_ALL_FOLDERS,
        selectedLibraryId: null,
        selectedKhetId: null,
        pendingDelete: false,
        scroll: {
            library: 0,
            scene: 0,
            nodes: 0,
        },
        layout: null,
        pointingAtList: false,
        consumeMove: false,
        consumeTurn: false,
    };

    if (renderer?.group && scene && !renderer.group.parent) {
        scene.add(renderer.group);
    }

    async function refreshSnapshot() {
        state.snapshot = await dataSource.snapshot();
        return state.snapshot;
    }

    function showNotice(title, message) {
        state.notice = { title, message };
    }

    function clearNotice() {
        state.notice = null;
    }

    function lockedNotice(region) {
        const copy = region.lockedId
            ? lockedFeatureCopy(region.lockedId)
            : { title: region.label || 'Locked', message: region.notice || 'This control is locked.' };
        showNotice(copy.title, copy.message);
    }

    function listMetrics(items, viewHeight) {
        const contentHeight = Math.max(viewHeight, items.length * LIST_ROW_HEIGHT);
        return { contentHeight, viewHeight };
    }

    function buildList(id, items, rect, scrollKey, selectedId) {
        const metrics = listMetrics(items, rect.h);
        state.scroll[scrollKey] = clampScrollOffset(state.scroll[scrollKey], metrics.contentHeight, metrics.viewHeight);
        const laidOut = items.map((item, index) => ({
            ...item,
            selected: item.id === selectedId,
            rect: {
                x: rect.x,
                y: rect.y + index * LIST_ROW_HEIGHT,
                w: rect.w,
                h: LIST_ROW_HEIGHT - 6,
            },
        }));
        return {
            id,
            rect,
            items: laidOut,
            scroll: state.scroll[scrollKey],
            contentHeight: metrics.contentHeight,
            scrollKey,
        };
    }

    function visibleListHits(list) {
        if (!list) return [];
        return list.items
            .map((item) => ({
                ...item,
                rect: {
                    ...item.rect,
                    y: item.rect.y - list.scroll,
                },
            }))
            .filter((item) => item.rect.y + item.rect.h >= list.rect.y && item.rect.y <= list.rect.y + list.rect.h)
            .map((item) => ({
                id: item.id,
                label: item.label,
                rect: {
                    x: item.rect.x,
                    y: Math.max(item.rect.y, list.rect.y),
                    w: item.rect.w,
                    h: item.rect.h,
                },
                disabled: Boolean(item.disabled),
                onClick: item.onClick,
                scrollable: true,
                listId: list.id,
            }));
    }

    function buildLayout() {
        const snap = state.snapshot || {};
        const tabs = tabRects().map((tab) => ({
            ...tab,
            active: tab.id === state.tab,
            onClick: () => setTab(tab.id),
        }));
        const lines = [];
        const buttons = [];
        let list = null;
        const locomotion = snap.locomotion || loadLocomotionSettings(storage);

        if (state.tab === 'nodes') {
            const typeLabel = snap.nodeType === 0 ? 'TreeHouse'
                : snap.nodeType === 1 ? "Friend's TreeHouse"
                    : snap.nodeType === 2 ? 'Owned node'
                        : 'Node';
            lines.push({ text: `${typeLabel}: ${snap.nodeId || 'TreeHouse'}`, y: 140, strong: true });
            lines.push({ text: 'Quick switch without leaving VR.', y: 168, muted: true });
            buttons.push(button('enter-treehouse', 'Enter TreeHouse', 36, 190, 220, 44, {
                onClick: () => actions.enterTreeHouse(),
            }));
            buttons.push(button('enter-guest', 'Guest / TreeHouse', 268, 190, 220, 44, {
                onClick: () => actions.enterGuest(),
            }));
            buttons.push(button('refresh-nodes', 'Refresh Nodes', 500, 190, 200, 44, {
                onClick: () => actions.refreshNodes(),
            }));
            buttons.push(button('treehouse-settings', 'TreeHouse Settings', 712, 190, 270, 44, {
                onClick: () => setTab('environment'),
            }));
            buttons.push(button('create-node', 'Create new Node', 36, 246, 220, 44, {
                disabled: true,
                lockedId: 'request-new-canister',
            }));
            const nodes = [...(snap.ownedNodes || []), ...(snap.availableNodes || [])]
                .map((entry) => (typeof entry === 'string' ? entry : entry?.canisterId || entry?.id))
                .filter(Boolean);
            const unique = [...new Set(nodes)];
            list = buildList(
                'node-list',
                unique.map((id) => ({
                    id: `node:${id}`,
                    label: id,
                    onClick: () => actions.enterNode(id),
                })),
                { x: 36, y: 308, w: 920, h: 230 },
                'nodes',
                snap.nodeId,
            );
        } else if (state.tab === 'library') {
            const filtered = filterLibraryEntries(snap.libraryEntries || [], {
                query: state.libraryQuery,
                folder: state.libraryFolder,
            });
            lines.push({ text: snap.storageLabel || '0 items · 0.0 MB stored locally', y: 140, strong: true });
            lines.push({
                text: `Folder: ${state.libraryFolder === LIBRARY_ALL_FOLDERS ? 'All' : state.libraryFolder}   Search: ${state.libraryQuery || '—'}   Showing ${filtered.length}`,
                y: 168,
                muted: true,
            });
            buttons.push(button('library-all', 'All folders', 36, 188, 150, 40, {
                active: state.libraryFolder === LIBRARY_ALL_FOLDERS,
                onClick: () => { state.libraryFolder = LIBRARY_ALL_FOLDERS; },
            }));
            (snap.libraryFolders || []).slice(0, 4).forEach((folder, index) => {
                buttons.push(button(`folder:${folder}`, folder, 196 + index * 150, 188, 142, 40, {
                    active: state.libraryFolder === folder,
                    onClick: () => { state.libraryFolder = folder; },
                }));
            });
            buttons.push(button('place-library', 'Place in Space', 792, 188, 190, 40, {
                disabled: !state.selectedLibraryId,
                notice: 'Select a Library item first.',
                onClick: () => actions.placeLibraryItem(state.selectedLibraryId),
            }));
            list = buildList(
                'library-list',
                filtered.map((entry) => ({
                    id: `lib:${entry.id}`,
                    label: `${entry.name}${entry.folder ? ` · ${entry.folder}` : ''}`,
                    onClick: () => { state.selectedLibraryId = entry.id; },
                })),
                { x: 36, y: 244, w: 920, h: 294 },
                'library',
                state.selectedLibraryId ? `lib:${state.selectedLibraryId}` : null,
            );
        } else if (state.tab === 'scene') {
            const editor = snap.editor || {};
            lines.push({
                text: editor.active ? '3D Edit Mode is on' : '3D Edit Mode is off',
                y: 140,
                strong: true,
            });
            buttons.push(button('toggle-edit', editor.active ? 'Exit Edit Mode' : 'Edit from Menu', 36, 160, 210, 42, {
                disabled: !editor.active,
                notice: 'Enter Edit Mode from the Home menu. Editing is not available inside a live world.',
                onClick: () => actions.setEditMode(false),
            }));
            buttons.push(button('undo', 'Undo', 258, 160, 110, 42, {
                disabled: !editor.canUndo,
                notice: 'Nothing to undo.',
                onClick: () => actions.undo(),
            }));
            buttons.push(button('redo', 'Redo', 380, 160, 110, 42, {
                disabled: !editor.canRedo,
                notice: 'Nothing to redo.',
                onClick: () => actions.redo(),
            }));
            buttons.push(button('focus-khet', 'Focus', 502, 160, 110, 42, {
                disabled: !state.selectedKhetId,
                notice: 'Select a placed object first.',
                onClick: () => actions.focusSelected(),
            }));
            buttons.push(button('delete-khet', state.pendingDelete ? 'Confirm Delete' : 'Delete', 624, 160, 170, 42, {
                disabled: !state.selectedKhetId,
                notice: 'Select a placed object first.',
                onClick: async () => {
                    if (!state.pendingDelete) {
                        state.pendingDelete = true;
                        showNotice('Delete object', 'Press Confirm Delete to remove the selected object.');
                        return;
                    }
                    await actions.deleteSelected();
                    state.pendingDelete = false;
                    state.selectedKhetId = null;
                    clearNotice();
                },
            }));
            list = buildList(
                'scene-list',
                (snap.khets || []).map((khet) => ({
                    id: `khet:${khet.khetId}`,
                    label: `${khet.khetId} · ${khet.khetType || 'Object'}`,
                    onClick: async () => {
                        state.selectedKhetId = khet.khetId;
                        state.pendingDelete = false;
                        await actions.selectKhet(khet.khetId);
                    },
                })),
                { x: 36, y: 220, w: 920, h: 318 },
                'scene',
                state.selectedKhetId ? `khet:${state.selectedKhetId}` : null,
            );
        } else if (state.tab === 'environment') {
            const env = snap.environment || DEFAULT_ENVIRONMENT;
            lines.push({ text: 'Sky and fog apply immediately and stay saved with TreeHouse.', y: 140, muted: true });
            ['day', 'sunset', 'night', 'starfield', 'neon', 'custom'].forEach((preset, index) => {
                const label = preset === 'neon' ? 'Neon' : preset[0].toUpperCase() + preset.slice(1);
                buttons.push(button(`sky:${preset}`, label, 36 + (index % 3) * 160, 170 + Math.floor(index / 3) * 52, 148, 46, {
                    active: env.skyPreset === preset,
                    onClick: () => actions.setSkyPreset(preset),
                }));
            });
            buttons.push(button('fog-toggle', env.fogEnabled ? 'Fog: On' : 'Fog: Off', 36, 236, 180, 46, {
                active: env.fogEnabled,
                onClick: () => actions.setFogEnabled(!env.fogEnabled),
            }));
            buttons.push(button('treehouse-settings-env', 'TreeHouse Settings', 232, 236, 230, 46, {
                onClick: () => showNotice('TreeHouse Settings', 'Sky, fog, and Edit Grid stay available here without signing in.'),
            }));
        } else if (state.tab === 'chat') {
            lines.push({ text: 'Recent chat (read-only)', y: 140, strong: true });
            const recent = snap.chatMessages || [];
            if (!recent.length) {
                lines.push({ text: 'No messages yet.', y: 172, muted: true });
            } else {
                recent.forEach((line, index) => {
                    lines.push({ text: line.slice(0, 72), y: 168 + index * 26, muted: index < recent.length - 1 });
                });
            }
            VR_CHAT_PHRASES.forEach((phrase, index) => {
                buttons.push(button(`phrase:${phrase}`, phrase, 36 + (index % 3) * 200, 340 + Math.floor(index / 3) * 52, 188, 44, {
                    onClick: () => actions.sendChatPhrase(phrase),
                }));
            });
        } else if (state.tab === 'settings') {
            lines.push({ text: 'VR locomotion comfort', y: 140, strong: true });
            buttons.push(button('turn-snap', 'Snap Turn', 36, 164, 160, 44, {
                active: locomotion.turnMode === 'snap',
                onClick: () => persistLocomotion({ turnMode: 'snap' }),
            }));
            buttons.push(button('turn-smooth', 'Smooth Turn', 208, 164, 170, 44, {
                active: locomotion.turnMode === 'smooth',
                onClick: () => persistLocomotion({ turnMode: 'smooth' }),
            }));
            buttons.push(button('snap-30', 'Snap 30°', 390, 164, 140, 44, {
                active: locomotion.snapTurnDegrees === 30,
                onClick: () => persistLocomotion({ snapTurnDegrees: 30 }),
            }));
            buttons.push(button('snap-45', 'Snap 45°', 542, 164, 140, 44, {
                active: locomotion.snapTurnDegrees === 45,
                onClick: () => persistLocomotion({ snapTurnDegrees: 45 }),
            }));
            buttons.push(button('teleport-toggle', locomotion.teleportEnabled ? 'Teleport: On' : 'Teleport: Off', 36, 224, 180, 44, {
                active: locomotion.teleportEnabled,
                onClick: () => persistLocomotion({ teleportEnabled: !locomotion.teleportEnabled }),
            }));
            const gridOn = Boolean(snap.editor?.gridVisible);
            buttons.push(button('grid-toggle', gridOn ? 'Edit Grid: On' : 'Edit Grid: Off', 228, 224, 190, 44, {
                active: gridOn,
                onClick: () => actions.setGridVisible(!gridOn),
            }));
            buttons.push(button('wallet', 'Wallet', 430, 224, 140, 44, {
                disabled: true,
                lockedId: 'wallet-btn',
            }));
            buttons.push(button('exit-vr', 'Exit VR', 36, 286, 160, 44, {
                onClick: () => actions.exitVR(),
            }));
        } else if (state.tab === 'profile') {
            lines.push({ text: snap.isGuest ? 'Guest session' : 'Signed in', y: 140, strong: true });
            lines.push({ text: `Username: ${snap.username || 'Guest'}`, y: 172 });
            lines.push({ text: `Identity: ${snap.principal || 'Not signed in'}`, y: 202, muted: true });
            const friends = snap.friends || { count: 0, names: [] };
            lines.push({
                text: friends.count ? `Friends: ${friends.count} · ${friends.names.join(', ')}` : 'Friends: none loaded',
                y: 232,
            });
            buttons.push(button('resume', 'Resume', 36, 270, 150, 44, {
                onClick: () => close(),
            }));
            buttons.push(button('reload', 'Reload', 198, 270, 150, 44, {
                onClick: () => actions.reload(),
            }));
            buttons.push(button('settings-locked', 'Settings', 360, 270, 150, 44, {
                disabled: Boolean(snap.isGuest),
                lockedId: 'settings-btn',
                onClick: () => setTab('settings'),
            }));
        }

        const hitRegions = [
            ...tabs.map((tab) => ({
                id: tab.id,
                label: tab.label,
                rect: tab.rect,
                disabled: false,
                onClick: tab.onClick,
            })),
            ...buttons,
            ...visibleListHits(list),
        ];

        state.layout = {
            title: 'Otherland VR',
            tabs,
            lines,
            buttons,
            list,
            notice: state.notice,
            hitRegions,
        };
        renderer?.draw(state.layout);
        return state.layout;
    }

    function persistLocomotion(patch) {
        const current = loadLocomotionSettings(storage);
        const next = saveLocomotionSettings({ ...current, ...patch }, storage);
        if (state.snapshot) state.snapshot.locomotion = next;
        if (typeof options.onLocomotionChange === 'function') {
            options.onLocomotionChange(next);
        }
        return next;
    }

    function redraw() {
        if ((state.tab === 'scene' || state.tab === 'settings') && typeof actions.editorState === 'function') {
            Promise.resolve(actions.editorState()).then((editor) => {
                if (!editor) return;
                state.snapshot = { ...(state.snapshot || {}), editor };
                if (state.open) buildLayout();
            }).catch(() => {});
        }
        return buildLayout();
    }

    function recenter() {
        if (!renderer?.group) return;
        const pose = getHeadPose();
        const position = pose.position || { x: 0, y: 1.6, z: 0 };
        const forward = pose.forward || { x: 0, y: 0, z: -1 };
        const length = Math.hypot(forward.x, forward.z) || 1;
        const fx = forward.x / length;
        const fz = forward.z / length;
        renderer.group.position.set(
            position.x + fx * MENU_OPEN_DISTANCE,
            position.y,
            position.z + fz * MENU_OPEN_DISTANCE,
        );
        renderer.group.lookAt(position.x, position.y, position.z);
        renderer.group.rotateY(Math.PI);
    }

    function open() {
        state.open = true;
        clearNotice();
        recenter();
        renderer?.setVisible(true);
        redraw();
        return refreshSnapshot().then(() => {
            if (state.open) redraw();
            return state;
        }).catch(() => state);
    }

    function close() {
        state.open = false;
        state.hoverId = null;
        state.pendingDelete = false;
        renderer?.setHover(null);
        renderer?.setVisible(false);
        return state;
    }

    function toggle() {
        if (state.open) return close();
        return open();
    }

    function setTab(id) {
        if (!SPATIAL_MENU_TABS.some((tab) => tab.id === id)) return state.tab;
        state.tab = id;
        state.pendingDelete = false;
        clearNotice();
        if (state.open) redraw();
        return state.tab;
    }

    function activateRegion(region) {
        if (!region) return null;
        if (region.disabled) {
            lockedNotice(region);
            redraw();
            return { id: region.id, disabled: true, notice: state.notice };
        }
        if (typeof region.onClick === 'function') {
            const result = region.onClick(region);
            redraw();
            if (result && typeof result.then === 'function') {
                result.then(() => {
                    if (state.open) redraw();
                }).catch(() => {});
            }
        } else {
            redraw();
        }
        return { id: region.id, disabled: false };
    }

    function handlePointer({ uv, selectJustPressed = false } = {}) {
        const layout = state.layout || buildLayout();
        const region = renderer?.hitTest
            ? renderer.hitTest(uv)
            : hitRegionAt(uv, layout.hitRegions, {
                width: renderer?.width || PANEL_LOGICAL_WIDTH,
                height: renderer?.height || PANEL_LOGICAL_HEIGHT,
            });
        state.hoverId = region?.id || null;
        const pixel = uvToPixel(uv, renderer?.width || PANEL_LOGICAL_WIDTH, renderer?.height || PANEL_LOGICAL_HEIGHT);
        state.pointingAtList = Boolean(layout.list && pointInRect(pixel, layout.list.rect));
        renderer?.setHover(state.hoverId);
        if (selectJustPressed && region) {
            return activateRegion(region);
        }
        return region;
    }

    function applyScroll(deltaY) {
        const layout = state.layout;
        if (!layout?.list || !state.pointingAtList) return 0;
        const key = layout.list.scrollKey;
        const next = clampScrollOffset(
            (state.scroll[key] || 0) + deltaY,
            layout.list.contentHeight,
            layout.list.rect.h,
        );
        const changed = next !== state.scroll[key];
        state.scroll[key] = next;
        if (changed) buildLayout();
        return next;
    }

    function raycastController(controller) {
        if (!controller || !renderer?.mesh || !state.open) return null;
        const raycaster = new THREE.Raycaster();
        if (typeof raycaster.setFromXRController === 'function') {
            raycaster.setFromXRController(controller);
        } else {
            return null;
        }
        const hits = raycaster.intersectObject(renderer.mesh, false);
        return hits[0] || null;
    }

    function update(dt, controllers = [], actionsFrame = {}) {
        state.consumeMove = false;
        state.consumeTurn = false;
        if (actionsFrame?.menu?.justPressed) {
            toggle();
        }
        if (!state.open) {
            return { consumeMove: false, consumeTurn: false, hoverId: null };
        }

        let hovered = null;
        for (const controller of controllers) {
            const hit = raycastController(controller);
            if (!hit?.uv) continue;
            const handedness = controller.inputSource?.handedness;
            const select = handedness === 'left'
                ? actionsFrame?.select?.left
                : actionsFrame?.select?.right;
            hovered = handlePointer({
                uv: hit.uv,
                selectJustPressed: Boolean(select?.justPressed),
            });
            if (hovered) break;
        }
        if (!hovered) {
            state.hoverId = null;
            state.pointingAtList = false;
            renderer?.setHover(null);
        }

        if (state.pointingAtList) {
            const moveY = actionsFrame?.move?.y || 0;
            const turnY = actionsFrame?.turn?.y || 0;
            const axis = Math.abs(moveY) >= Math.abs(turnY) ? moveY : turnY;
            if (Math.abs(axis) > 0.12) {
                applyScroll(axis * SCROLL_SPEED * (dt || 1 / 60));
                state.consumeMove = Math.abs(moveY) >= Math.abs(turnY);
                state.consumeTurn = Math.abs(turnY) > Math.abs(moveY);
            } else {
                state.consumeMove = Math.abs(moveY) > 0.12;
                state.consumeTurn = Math.abs(turnY) > 0.12;
            }
        }

        return {
            consumeMove: state.consumeMove,
            consumeTurn: state.consumeTurn,
            hoverId: state.hoverId,
        };
    }

    function getPanelGroup() {
        return renderer?.group || null;
    }

    function dispose() {
        close();
        renderer?.dispose();
    }

    return {
        toggle,
        open,
        close,
        setTab,
        update,
        getPanelGroup,
        dispose,
        handlePointer,
        applyScroll,
        redraw,
        refreshSnapshot,
        getState() {
            return {
                open: state.open,
                tab: state.tab,
                hoverId: state.hoverId,
                notice: state.notice,
                scroll: { ...state.scroll },
                layout: state.layout,
                selectedLibraryId: state.selectedLibraryId,
                selectedKhetId: state.selectedKhetId,
            };
        },
        persistLocomotion,
    };
}
