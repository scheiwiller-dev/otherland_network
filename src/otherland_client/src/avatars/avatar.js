/** Local avatar mesh, appearance, and populate-avatar UI for the current world. */

import { khetController } from '../khet/controller.js';
import { sceneObjects, animationMixers, khetState } from '../runtime/sceneContext.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('avatar');

// Avatar State
export const avatarState = {
    avatarBody: null,
    avatarMesh: null,
    selectedAvatarId: null,
    viewerOnly: false,
    hasObjectPickedUp: false,
    collidingWithGround: new Set(), // remove?

    // Properties
    isGrounded: false,
    wasGrounded: false,
    lastGroundedY: 0,
    canJump: true,
    lastLandingTime: 0, // Initialize landing time
    stepSmoother: null,


    setAvatarBody (newBody) {
        this.avatarBody = newBody;
        this.stepSmoother = null;
        return;
    },
    setAvatarMesh (newMesh) {
        this.avatarMesh = newMesh;
        return;
    },
    getAvatarMesh () {
        return this.avatarMesh;
    },
    setSelectedAvatarId (newId) {
        this.selectedAvatarId = newId;
        return;
    },
    getSelectedAvatarId () {
        return this.selectedAvatarId;
    }
};

// Populate avatar selection buttons from the current world's allowed picks.
export async function populateAvatarButtons() {
    const avatarButtonsContainer = document.getElementById("avatar-container");
    if (!avatarButtonsContainer) return;
    avatarButtonsContainer.innerHTML = "";
    const { avatarSession } = await import('./session.js');
    const { loadCustomAvatars } = await import('./customStore.js');
    const { buildJoinPickerOptions, pickSyncId } = await import('./picker.js');
    const built = buildJoinPickerOptions({
        policy: avatarSession.policy,
        standardAvatars: avatarSession.standardAvatars,
        customState: loadCustomAvatars(),
        worldKhets: khetController.khets,
    });
    for (const option of built.options) {
        const button = document.createElement('button');
        button.textContent = option.name;
        button.setAttribute('data-avatar', option.id);
        button.addEventListener('click', async () => {
            log.info(`Selected Avatar ${option.name}`);
            avatarSession.setPick({ kind: option.kind, id: option.id });
            const { worldController } = await import('../runtime/worldLoader.js');
            await worldController.applyJoinPick({ sceneObjects, animationMixers, khetState });
            const syncId = pickSyncId(avatarSession.pick);
            const { online } = await import('../network/peermesh.js');
            if (online.connected && syncId) online.send('avatar', syncId);
        });
        avatarButtonsContainer.appendChild(button);
    }
}