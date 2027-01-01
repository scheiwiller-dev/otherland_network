/** Main animation loop: movement, portals, screens, peers, radar, and name tags. */
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

import { viewerState, sceneObjects, khetState } from '../runtime/sceneContext.js';
import { avatarState } from '../avatars/avatar.js';
import { nodeSettings } from '../runtime/nodeState.js';
import { getUserNodeActor } from '../nodes/nodeManager.js';
import { online } from '../network/peermesh.js';
import { applyPlayerMovement } from './movement.js';
import { worldStreaming } from '../runtime/largeWorld.js';
import { portalRuntime } from '../runtime/portals.js';
import { screenRuntime } from '../runtime/screens.js';
import { peerSync } from '../runtime/peerSync.js';
import { updatePresenceRadar } from '../ui/presenceRadar.js';
import { replicantRuntime } from '../entities/replicantApi.js';
import { user } from '../identity/user.js';
import { isNetworkNodeType } from '../network/networkSession.js';
import { updateNameTags } from '../avatars/nameTags.js';
import { createLogger } from '../utils/logger.js';
import {
    shouldRunBackgroundCanisterWork,
    shouldSendPositionUpdate,
    tabIsVisible,
} from '../nodes/cycleGuards.js';

const log = createLogger('animation');

function refreshChatModerationSafe() {
    import('../social/chat.js').then(({ refreshChatModeration }) => refreshChatModeration()).catch(() => {});
}

// Sync Variables
let lastPositionUpdate = 0;
const POSITION_UPDATE_INTERVAL = 1000; // 1 second
let lastPlayerQuery = 0;
const PLAYER_QUERY_INTERVAL = 5000; // 5 seconds
let lastSentPosition = null;
let lastSentPositionAt = 0;
let othersPresent = false;
let visibilityBound = false;

function backgroundWorkAllowed() {
    return shouldRunBackgroundCanisterWork({
        signedIn: true,
        inNetworkNode: isNetworkNodeType(),
        visible: tabIsVisible(),
    });
}

function currentAvatarPosition() {
    const isVR = !!(viewerState.renderer && viewerState.renderer.xr && viewerState.renderer.xr.isPresenting);
    return isVR && avatarState.avatarBody
        ? avatarState.avatarBody.translation()
        : (viewerState.playerRig ? viewerState.playerRig.position : avatarState.avatarMesh.position);
}

const animationMixers = [];
const timer = new THREE.Timer();

// Send position to canister every 1s
async function sendPositionUpdate() {
    if (!backgroundWorkAllowed()) return;
    if (!(avatarState.avatarMesh || viewerState.playerRig)) return;
    try {
        const pos = currentAvatarPosition();
        const next = { x: pos.x, y: pos.y, z: pos.z };
        if (!shouldSendPositionUpdate({
            visible: tabIsVisible(),
            inNetworkNode: true,
            othersPresent,
            lastSent: lastSentPosition,
            next,
            lastSentAt: lastSentPositionAt,
        })) {
            return;
        }
        const actor = await getUserNodeActor();
        if (!actor) return;
        await actor.updatePosition([pos.x, pos.y, pos.z]);
        lastSentPosition = next;
        lastSentPositionAt = Date.now();
    } catch (error) {
        log.error("Failed to update position:", error);
    }
}

// Check nearby players every 5s
async function queryPlayerPositions() {
    if (!backgroundWorkAllowed()) return;
    if (isNetworkNodeType()) {

        const actor = await getUserNodeActor();
        if (!actor) return;
        const allPositions = await actor.getAllPlayerPositions(); // Returns [principal, [x, y, z]] pairs
        const selfPrincipal = user.getUserPrincipal() || '2vxsx-fae';
        const present = [];
        allPositions.forEach(([principal, [x, y, z]]) => {
            const principalText = principal.toText();
            // Exclude yourself (compare IC principals, not PeerJS IDs)
            if (principalText !== selfPrincipal) {
                present.push(principalText);
                const peerId = online.peerIdForPrincipal(principalText) || principalText;
                online.latestPositions.set(peerId, { position: { x, y, z }, quaternion: { x: 0, y: 0, z: 0, w: 1 } });
                online.peerLabels.set(peerId, principalText);
            }
        });
        othersPresent = present.length > 0;
        online.reconcileSessionPlayers?.(present);
        if (othersPresent) {
            await online.connectToNearbyPeers();
            await online.handleSignaling();
        }
        import('../social/chat.js').then(({ chat }) => {
            chat.notePlayersPresent(present);
            chat.refreshModeration?.();
            chat.pollNetworkHistory?.();
        }).catch((error) => {
            log.warn('Could not update chat presence:', error);
        });
        import('./worldRuntime.js').then(({ refreshLifecycle }) => refreshLifecycle()).catch(() => {});
        refreshChatModerationSafe();
    }
}

// Animation Handler
export const animator = {

    isAnimating: false,
    positionInterval: null,
    queryInterval: null,

    // Start animation Loop
    start() {
        if (!RAPIER) {
            log.error('RAPIER not fully initialized. Delaying animation start.');
            setTimeout(animator.start, 100); // Retry after 100ms
            return;
        }
        if (!this.isAnimating) {
            this.isAnimating = true;

            this.positionInterval = setInterval(() => {
                const currentTime = performance.now();
                if (currentTime - lastPositionUpdate >= POSITION_UPDATE_INTERVAL) {
                    sendPositionUpdate(); // Runs async, doesn’t block
                    lastPositionUpdate = currentTime;
                }
            }, 1000);

            this.queryInterval = setInterval(() => {
                const currentTime = performance.now();
                if (currentTime - lastPlayerQuery >= PLAYER_QUERY_INTERVAL) {
                    queryPlayerPositions();
                    lastPlayerQuery = currentTime;
                }
            }, 5000);

            viewerState.renderer.setAnimationLoop(() => animator.renderFrame());
            if (typeof document !== 'undefined' && !visibilityBound) {
                visibilityBound = true;
                document.addEventListener('visibilitychange', () => {
                    if (!animator.isAnimating || !tabIsVisible()) return;
                    queryPlayerPositions();
                    sendPositionUpdate();
                });
            }
        }
    },

    // Stop animation Loop
    stop() {
        this.isAnimating = false;
        if (this.positionInterval) {
            clearInterval(this.positionInterval);
            this.positionInterval = null;
        }
        if (this.queryInterval) {
            clearInterval(this.queryInterval);
            this.queryInterval = null;
        }
        lastSentPosition = null;
        lastSentPositionAt = 0;
        othersPresent = false;
    },

    // Fallback Animation Loop
    animate() {
        if (!animator.isAnimating) return;
        requestAnimationFrame(animator.animate);
        animator.renderFrame();
    },

    // Main Render Loop
    renderFrame() {

        // Always render even if not animating 
        if (!animator.isAnimating) {
            if (viewerState.renderer) {
                viewerState.renderer.render(viewerState.scene, viewerState.camera);
            }
            return;
        }

        // World step
        timer.update();
        const delta = timer.getDelta();
        viewerState.world.step(viewerState.eventQueue, delta);

        // Execute Khet Code
        khetState.executors.forEach(executor => executor());

        // Handle player input and movement
        if (!viewerState.sceneEditorActive) {
            applyPlayerMovement(delta);
        }

        const isVRRender = !!(viewerState.renderer && viewerState.renderer.xr && viewerState.renderer.xr.isPresenting);

        // Sync all scene objects with their physics bodies, skipping picked-up objects
        sceneObjects.forEach(obj => {
            if (viewerState.sceneEditorActive) return;
            if (obj.userData?.behaviorAnimated) return;
            if (obj.userData && obj.userData.body && !obj.userData.isAvatar) {
                
                if (obj.userData.isPickedUp) {
                    
                // Calculate the offset in world space based on avatar's position and orientation
                const avatarPos = isVRRender && avatarState.avatarBody
                    ? avatarState.avatarBody.translation()
                    : (viewerState.playerRig ? viewerState.playerRig.position : avatarState.avatarMesh.position);
                const offset = new THREE.Vector3(0, 1, 1); // y=1 (above), z=-0.3 (in front)
                offset.applyQuaternion(avatarState.avatarMesh.quaternion); // Align with avatar's rotation
                obj.position.copy(avatarPos).add(offset); // Set position in world space

                // Sync mesh with body
                const pos = obj.userData.body.translation();
                obj.position.set(pos.x, pos.y, pos.z);

                } else {

                    // Posiotion
                    const pos = obj.userData.body.translation();
                    obj.position.set(pos.x, pos.y, pos.z);

                    // Rotation
                    if (obj !== avatarState.avatarMesh) {
                        const rot = obj.userData.body.rotation();
                        obj.quaternion.set(rot.x, rot.y, rot.z, rot.w);
                    }
                }
            }
        });

        // Update individual Object Animations
        animationMixers.forEach(mixer => mixer.update(delta));
        
        // Hide player indicator (red sphere) in VR to fix left-eye only artifact
        if (viewerState.playerIndicator) {
            viewerState.playerIndicator.visible = !isVRRender;
        }

        if (typeof viewerState.editorFrameHook === 'function') {
            viewerState.editorFrameHook();
        }

        worldStreaming.forceVisible = Boolean(viewerState.sceneEditorActive);
        if (viewerState.camera) {
            worldStreaming.update(viewerState.camera.position);
            import('../runtime/worldLoader.js').then(({ worldController }) => {
                worldController.updateLodFromViewer(viewerState.camera.position);
            }).catch(() => {});
        }

        portalRuntime.updateFromViewer(delta);
        screenRuntime.updateFromViewer(delta);
        import('../runtime/behaviors.js').then(({ behaviorRuntime }) => {
            behaviorRuntime.updateFromViewer();
        }).catch(() => {});
        import('../runtime/interactions.js').then(({ interactionRuntime }) => {
            interactionRuntime.updateFromViewer();
        }).catch(() => {});
        import('../runtime/worldLights.js').then(({ worldLightRuntime }) => {
            worldLightRuntime.manager?.updateCulling(viewerState.camera);
        }).catch(() => {});
        replicantRuntime.updateFromViewer(delta);
        peerSync.tick();
        updatePresenceRadar();
        import('../ui/actionHints.js').then(({ updateActionHints }) => updateActionHints()).catch(() => {});
        updateNameTags();

        // Render main scene - use XR camera in VR for correct viewpoint
        const renderCamera = isVRRender ? viewerState.renderer.xr.getCamera() : viewerState.camera;
        if (!isVRRender) {
            portalRuntime.renderBeforeMainPass();
        }
        viewerState.renderer.render(viewerState.scene, renderCamera);
        if (!isVRRender) {
            screenRuntime.renderAfterMainPass();
        }

        // Render mini-map (skip in XR mode to avoid framebuffer conflicts)
        if (!isVRRender) {
            viewerState.miniMapRenderer.render(viewerState.scene, viewerState.miniMapCamera);
        }
    }
}