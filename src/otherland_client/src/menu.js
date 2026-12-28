/**
 * Menu composition root — wires UI modules and starts the 3D viewer.
 */
import { viewerState } from './runtime/sceneContext.js';
import { initViewer } from './runtime/viewerInit.js';
import { initChat } from './social/chat.js';
import { vrManager } from './vr/vrui.js';

import { initKeys, keys } from './input/keys.js';
import { initTabs } from './ui/tabs.js';
import { initLockedFeatures } from './ui/lockedFeature.js';
import { initAuthScreens, showLoggedInUI } from './ui/authScreens.js';
import { initProfile } from './ui/profile.js';
import { initTreehouseControls } from './ui/treehouseControls.js';
import { initTreehouseSettings } from './ui/treehouseSettings.js';
import { initNodeAssets } from './ui/nodeAssets.js';
import { initNodeSettings } from './ui/nodeSettings.js';
import { initGameMenu, escButtonPress, userIsInWorld, enterViewer, leaveViewer } from './ui/gameMenu.js';
import { initVrSession } from './ui/vrSession.js';
import { initLibraryPanel } from './ui/libraryPanel.js';
import { initLibraryPlace } from './ui/libraryPlace.js';
import { initSceneEditor } from './editor/sceneEditor.js';
import { initWorldLifecycleUi } from './ui/worldLifecycleUi.js';
import { initWorldStateControls } from './ui/worldStateControls.js';
import { portalRuntime } from './runtime/portals.js';
import { screenRuntime } from './runtime/screens.js';
import { initScreenVisitorHud } from './ui/screenVisitor.js';
import { initPresenceRadar } from './ui/presenceRadar.js';
import { initLiveControls } from './input/liveControls.js';
import { initMinimapHud } from './ui/minimap.js';
import { startPresenceHeartbeat } from './social/friendsPresence.js';
import { peerSync } from './runtime/peerSync.js';
import { initAdminWasm } from './ui/adminWasm.js';
import { initAdminPanel } from './ui/adminPanel.js';
import { initAppTopbar } from './ui/appTopbar.js';
import { initDirectorySettings } from './ui/directorySettings.js';
import { initProfileAvatars } from './ui/profileAvatars.js';
import { initStandardAvatarsPanel } from './ui/standardAvatarsPanel.js';
import { bindAvatarPolicyForm } from './ui/avatarPolicyForm.js';
import { registerEscapeHandler, registerShowLoggedInUI } from './ui/menuEvents.js';
import { createLogger } from './utils/logger.js';

const log = createLogger('menu');

export { keys };
export { escButtonPress, userIsInWorld, enterViewer, leaveViewer };
export { showLoggedInUI };

registerEscapeHandler(escButtonPress);
registerShowLoggedInUI(showLoggedInUI);

// Immediate UI wiring (DOM nodes already present via index.html)
initTabs();
initLockedFeatures();
initKeys({
    onEscape: escButtonPress,
    onDebugVr: () => vrManager.debugControllerState(),
});
initProfile();
initProfileAvatars();
initGameMenu();
initLiveControls();

document.addEventListener('DOMContentLoaded', async () => {
    viewerState.ready = initViewer().then(() => Promise.all([
        portalRuntime.ensureModules().then(() => portalRuntime.bindLiveInput()),
        screenRuntime.ensureModules().then(() => screenRuntime.ensure()),
    ])).catch((error) => {
        log.error('Failed to initialize the 3D viewer:', error);
    });

    initTreehouseControls();
    initTreehouseSettings();
    initNodeAssets();
    initNodeSettings();
    initStandardAvatarsPanel().catch(() => {});
    bindAvatarPolicyForm({
        mode: 'node-avatar-mode',
        viewer: 'node-allow-viewer',
        save: 'node-avatar-policy-save',
    }, { statusId: 'node-avatar-policy-status' }).catch(() => {});
    initVrSession();
    initLibraryPanel();
    initLibraryPlace();
    initSceneEditor();
    import('./avatars/customizer.js').then(({ initAvatarCustomizer }) => initAvatarCustomizer()).catch(() => {});
    initWorldLifecycleUi();
    initWorldStateControls();
    initScreenVisitorHud();
    initPresenceRadar();
    initMinimapHud();
    peerSync.bind();
    initAdminWasm();
    initAdminPanel();
    initAppTopbar();
    initDirectorySettings();
    import('./ui/worldLists.js').then(({ renderWorldLists }) => renderWorldLists()).catch(() => {});

    await initAuthScreens();

    initChat();
    startPresenceHeartbeat();
});
