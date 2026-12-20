import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/examples/jsm/webxr/XRControllerModelFactory.js';
import { HTMLMesh } from 'three/examples/jsm/interactive/HTMLMesh.js';
import RAPIER from '@dimforge/rapier3d-compat';

import { viewerState, sceneObjects } from './runtime/sceneContext.js';
import { avatarState } from './avatar.js';
import { createLogger } from './utils/logger.js';
import { createInputActions, snapshotHandForDebug } from './vr/inputActions.js';
import {
    computeSmoothMove,
    computeTurnYawDelta,
    loadLocomotionSettings,
    saveLocomotionSettings,
    setTeleportEnabled as persistTeleportEnabled,
    setTurnMode as persistTurnMode,
    shouldUseTeleport,
} from './vr/locomotion.js';
import {
    createRigSyncState,
    playspaceOriginFromAvatar,
    resetRigSyncState,
    rotatePositionAroundPoint,
    stepRoomScale,
    yawFromQuaternion,
} from './vr/rigSync.js';

const log = createLogger('vrui');

const _headWorld = new THREE.Vector3();
const _headQuat = new THREE.Quaternion();
const _forward = new THREE.Vector3();

function xrCamera() {
    return viewerState.renderer?.xr?.getCamera?.() || null;
}

function headsetLocalPose() {
    const camera = xrCamera();
    if (!camera) return { x: 0, y: 1.6, z: 0 };
    return { x: camera.position.x, y: camera.position.y, z: camera.position.z };
}

function headsetWorldPose() {
    const camera = xrCamera();
    if (!camera) {
        const rig = viewerState.playerRig;
        return {
            position: { x: rig?.position.x || 0, y: rig?.position.y || 0, z: rig?.position.z || 0 },
            yaw: rig?.rotation.y || 0,
        };
    }
    camera.getWorldPosition(_headWorld);
    camera.getWorldQuaternion(_headQuat);
    return {
        position: { x: _headWorld.x, y: _headWorld.y, z: _headWorld.z },
        yaw: yawFromQuaternion(_headQuat),
    };
}

function flattenForward(object3d) {
    if (!object3d) return { x: 0, z: -1 };
    object3d.getWorldDirection(_forward);
    _forward.y = 0;
    if (_forward.lengthSq() < 1e-8) return { x: 0, z: -1 };
    _forward.normalize();
    return { x: _forward.x, z: _forward.z };
}

// VR controller management
export const vrManager = {

    controllers: [],
    controllerGrips: [],
    teleportRaycaster: new THREE.Raycaster(),
    teleportMarker: null,
    isTeleporting: false,
    pendingTeleportPosition: null,
    teleportAimActive: false,
    lastDebugTime: 0,
    inputActions: createInputActions(),
    lastFrame: null,
    locomotionSettings: loadLocomotionSettings(),
    rigSyncState: createRigSyncState(),
    menuToggled: false,

    controllerState: {
        left: snapshotHandForDebug(null),
        right: snapshotHandForDebug(null),
    },

    uiPanels: [],

    initVRControllers() {
        log.debug('Initializing VR controllers...');

        this.pendingTeleportPosition = null;
        this.teleportAimActive = false;
        this.isTeleporting = false;
        this.lastDebugTime = 0;
        this.inputActions.reset();
        this.lastFrame = null;
        this.locomotionSettings = loadLocomotionSettings();
        resetRigSyncState(this.rigSyncState);
        this.menuToggled = false;

        viewerState.renderer.xr.addEventListener('sessionstart', () => {
            const camera = xrCamera();

            if (camera?.parent) {
                camera.parent.remove(camera);
            }

            viewerState.playerRig.add(camera);
            camera.position.y = 1.6;

            this.inputActions.reset();
            resetRigSyncState(this.rigSyncState);
            this.locomotionSettings = loadLocomotionSettings();

            this.createUIPanel('main-menu', new THREE.Vector3(0, 1.5, -1), new THREE.Euler(-Math.PI / 6, 0, 0), 0.5);

            log.debug('VR session started - XR camera attached to playerRig');

            if (viewerState.controls && viewerState.controls.isLocked) {
                viewerState.controls.unlock();
            }
        });

        viewerState.renderer.xr.addEventListener('sessionend', () => {
            log.debug('VR session ended');
            this.uiPanels.forEach(panel => {
                this.removeUIPanel(panel.id);
            });
            this.inputActions.reset();
            resetRigSyncState(this.rigSyncState);
            this.teleportAimActive = false;
            this.isTeleporting = false;
            if (this.teleportMarker) this.teleportMarker.visible = false;
        });

        for (let i = 0; i < 2; i++) {
            const controller = viewerState.renderer.xr.getController(i);
            log.debug(`Controller ${i} created:`, controller);

            viewerState.playerRig.add(controller);

            const controllerModelFactory = new XRControllerModelFactory();
            const controllerGrip = viewerState.renderer.xr.getControllerGrip(i);
            controllerGrip.add(controllerModelFactory.createControllerModel(controllerGrip));
            viewerState.playerRig.add(controllerGrip);

            this.controllers.push(controller);
            this.controllerGrips.push(controllerGrip);

            controller.addEventListener('selectstart', (event) => {
                log.debug(`Controller ${i} select button pressed`);
                this.handleControllerSelectStart(i, event);
            });

            controller.addEventListener('selectend', (event) => {
                log.debug(`Controller ${i} select button released`);
                this.handleControllerSelectEnd(i, event);
            });

            controller.addEventListener('squeezestart', (event) => {
                log.debug(`Controller ${i} squeeze button pressed`);
                this.handleControllerSqueezeStart(i, event);
            });

            controller.addEventListener('squeezeend', (event) => {
                log.debug(`Controller ${i} squeeze button released`);
                this.handleControllerSqueezeEnd(i, event);
            });

            controller.addEventListener('selectstart', () => {
                this.handleVRUIInteraction(controller, 'selectstart');
            });
            controller.addEventListener('selectend', () => {
                this.handleVRUIInteraction(controller, 'selectend');
            });

            controller.addEventListener('connected', (event) => {
                log.debug(`Controller ${i} connected:`, event.data);
                log.debug(`Controller ${i} gamepad:`, event.data.gamepad);
                if (event.data.gamepad) {
                    log.debug(`Controller ${i} has ${event.data.gamepad.buttons.length} buttons and ${event.data.gamepad.axes.length} axes`);
                }
                controller.inputSource = event.inputSource || event.data;
                if (controller.model) {
                    controller.model.visible = false;
                    log.debug(`Hidden default model for controller ${i}`);
                }
            });

            controller.addEventListener('disconnected', () => {
                log.debug(`Controller ${i} disconnected`);
                controller.inputSource = null;
            });
        }

        this.createTeleportMarker();

        log.debug('VR controllers initialized');
    },

    createTeleportMarker() {
        log.debug('Creating teleport marker...');

        const markerGeometry = new THREE.RingGeometry(0.1, 0.15, 16);
        const markerMaterial = new THREE.MeshBasicMaterial({
            color: 0x00ff00,
            transparent: true,
            opacity: 0.8,
            side: THREE.DoubleSide
        });

        this.teleportMarker = new THREE.Mesh(markerGeometry, markerMaterial);
        this.teleportMarker.rotation.x = -Math.PI / 2;
        this.teleportMarker.visible = false;
        viewerState.scene.add(this.teleportMarker);

        log.debug('Teleport marker created');
    },

    createUIPanel(elementId, position = new THREE.Vector3(0, 1.5, -1), rotation = new THREE.Euler(-Math.PI / 6, 0, 0), scale = 0.5, attachToRig = true) {
        const uiElement = document.getElementById(elementId);
        if (!uiElement) {
            log.error(`Element with id '${elementId}' not found`);
            return null;
        }

        const clonedElement = uiElement.cloneNode(true);
        clonedElement.style.position = 'absolute';
        clonedElement.style.left = '-9999px';
        clonedElement.style.top = '0';
        clonedElement.style.width = '800px';
        clonedElement.style.height = '600px';
        clonedElement.style.display = 'flex';
        document.body.appendChild(clonedElement);

        const htmlMesh = new HTMLMesh(clonedElement);
        htmlMesh.position.copy(position);
        htmlMesh.rotation.copy(rotation);
        htmlMesh.scale.setScalar(scale);

        const parent = attachToRig ? viewerState.playerRig : viewerState.scene;
        parent.add(htmlMesh);

        const panel = {
            id: elementId,
            mesh: htmlMesh,
            element: clonedElement,
            position: position,
            rotation: rotation,
            scale: scale,
            attachToRig: attachToRig
        };
        this.uiPanels.push(panel);

        log.debug(`VR UI panel created for '${elementId}'`);
        return panel;
    },

    removeUIPanel(panelId) {
        const panelIndex = this.uiPanels.findIndex(p => p.id === panelId);
        if (panelIndex === -1) return;

        const panel = this.uiPanels[panelIndex];
        const parent = panel.attachToRig ? viewerState.playerRig : viewerState.scene;
        parent.remove(panel.mesh);
        document.body.removeChild(panel.element);
        this.uiPanels.splice(panelIndex, 1);

        log.debug(`VR UI panel removed for '${panelId}'`);
    },

    collectInputSources() {
        const session = viewerState.renderer?.xr?.getSession?.();
        if (session?.inputSources) {
            return Array.from(session.inputSources);
        }
        return this.controllers.map((controller) => controller.inputSource).filter(Boolean);
    },

    sampleActions(now = (typeof performance !== 'undefined' ? performance.now() : Date.now())) {
        this.lastFrame = this.inputActions.update(this.collectInputSources(), {
            now,
            turnMode: this.locomotionSettings.turnMode,
        });
        this.controllerState.left = snapshotHandForDebug(this.lastFrame.left);
        this.controllerState.right = snapshotHandForDebug(this.lastFrame.right);
        this.menuToggled = Boolean(this.lastFrame.actions.menu.toggled);
        return this.lastFrame;
    },

    handleControllerSelectStart(controllerIndex, event) {
        log.debug(`Controller ${controllerIndex} select button pressed`);
        if (!this.locomotionSettings.teleportEnabled) return;

        const controller = this.controllers[controllerIndex];
        if (!controller || controller.inputSource?.handedness !== 'left') return;

        this.teleportAimActive = true;
        this.isTeleporting = true;

        this.teleportRaycaster.setFromXRController(controller);
        const intersects = this.teleportRaycaster.intersectObjects(sceneObjects, true);
        if (intersects.length > 0) {
            const intersection = intersects[0];
            this.teleportMarker.position.copy(intersection.point);
            this.teleportMarker.position.y += 0.02;
            this.teleportMarker.visible = true;
            this.pendingTeleportPosition = intersection.point.clone();
            log.debug(`[Teleport] Initial preview at`, intersection.point);
        }
    },

    handleControllerSelectEnd(controllerIndex, event) {
        log.debug(`Controller ${controllerIndex} select button released`);
        if (!this.locomotionSettings.teleportEnabled) return;

        const controller = this.controllers[controllerIndex];
        if (!controller || controller.inputSource?.handedness !== 'left') return;

        if (this.teleportAimActive && this.pendingTeleportPosition) {
            this.performTeleport();
        } else {
            this.teleportMarker.visible = false;
            this.teleportAimActive = false;
            this.isTeleporting = false;
        }
    },

    performTeleport() {
        if (!this.pendingTeleportPosition) return;

        log.debug('Executing teleport to:', this.pendingTeleportPosition);

        if (avatarState.avatarBody) {
            const newPos = avatarState.avatarBody.translation();
            newPos.x = this.pendingTeleportPosition.x;
            newPos.z = this.pendingTeleportPosition.z;
            avatarState.avatarBody.setTranslation(newPos, true);
            avatarState.avatarBody.wakeUp();
            log.debug('Avatar body position updated');
        }

        this.syncPlayspaceToAvatar();

        this.teleportMarker.visible = false;
        this.isTeleporting = false;
        this.teleportAimActive = false;
        this.pendingTeleportPosition = null;

        log.debug('Teleport completed');
    },

    handleControllerSqueezeStart(controllerIndex, event) {
        log.debug(`Controller ${controllerIndex} squeeze start`);
    },

    handleControllerSqueezeEnd(controllerIndex, event) {
        log.debug(`Controller ${controllerIndex} squeeze end`);
    },

    handleVRUIInteraction(controller, eventType) {
        if (!controller) return;

        const raycaster = new THREE.Raycaster();
        raycaster.setFromXRController(controller);

        const uiMeshes = this.uiPanels.map(panel => panel.mesh);
        const intersects = raycaster.intersectObjects(uiMeshes, true);

        if (intersects.length > 0) {
            const intersectedMesh = intersects[0].object;
            const panel = this.uiPanels.find(p => p.mesh === intersectedMesh || intersectedMesh.parent === p.mesh);

            if (panel && panel.element) {
                const uv = intersects[0].uv;
                if (uv) {
                    const rect = panel.element.getBoundingClientRect();
                    const x = uv.x * rect.width;
                    const y = (1 - uv.y) * rect.height;

                    const event = new MouseEvent(eventType === 'selectstart' ? 'mousedown' : 'mouseup', {
                        clientX: x,
                        clientY: y,
                        button: 0,
                        bubbles: true
                    });

                    panel.element.dispatchEvent(event);
                    log.debug(`VR UI interaction: ${eventType} at (${x.toFixed(1)}, ${y.toFixed(1)}) on ${panel.id}`);
                }
            }
        }
    },

    applyColliderDelta(dx, dz) {
        if (!avatarState.avatarBody || !viewerState.characterController) return { x: 0, z: 0 };
        if (dx === 0 && dz === 0) return { x: 0, z: 0 };

        const collider = avatarState.avatarBody.collider(0);
        viewerState.characterController.computeColliderMovement(
            collider,
            new RAPIER.Vector3(dx, 0, dz)
        );
        const corrected = viewerState.characterController.computedMovement();
        const newPosition = avatarState.avatarBody.translation();
        newPosition.x += corrected.x;
        newPosition.z += corrected.z;
        avatarState.avatarBody.setTranslation(newPosition, true);
        avatarState.avatarBody.wakeUp();
        return { x: corrected.x, z: corrected.z };
    },

    locomotionForward() {
        if (this.locomotionSettings.orientation === 'controller') {
            const left = this.controllers.find((controller) => controller.inputSource?.handedness === 'left');
            if (left) return flattenForward(left);
        }
        return flattenForward(xrCamera());
    },

    applyStickLocomotion(delta) {
        if (!avatarState.avatarBody || !avatarState.isGrounded || !this.lastFrame) return;

        const move = this.lastFrame.actions.move;
        const displacement = computeSmoothMove({
            move,
            forward: this.locomotionForward(),
            delta,
            speed: this.locomotionSettings.moveSpeed,
        });
        if (displacement.x === 0 && displacement.z === 0) return;

        this.applyColliderDelta(displacement.x, displacement.z);
    },

    applyTurn() {
        if (!viewerState.playerRig || !this.lastFrame) return;
        const yawDelta = computeTurnYawDelta({
            turn: this.lastFrame.actions.turn,
            turnMode: this.locomotionSettings.turnMode,
            delta: this.lastDelta || 1 / 60,
            snapTurnDegrees: this.locomotionSettings.snapTurnDegrees,
            smoothTurnSpeed: this.locomotionSettings.smoothTurnSpeed,
        });
        if (!yawDelta) return;

        const head = headsetWorldPose();
        const rotated = rotatePositionAroundPoint(viewerState.playerRig.position, head.position, yawDelta);
        viewerState.playerRig.position.x = rotated.x;
        viewerState.playerRig.position.z = rotated.z;
        viewerState.playerRig.rotation.y += yawDelta;
        viewerState.playerRig.updateMatrixWorld(true);
    },

    applyRoomScale() {
        if (!avatarState.avatarBody || !viewerState.playerRig) return;

        const local = headsetLocalPose();
        const body = avatarState.avatarBody.translation();
        const step = stepRoomScale(this.rigSyncState, {
            headsetLocal: local,
            // Room-scale deltas live in play-space / rig yaw, not look yaw.
            headsetYaw: viewerState.playerRig.rotation.y || 0,
            bodyPosition: { x: body.x, y: body.y, z: body.z },
        });

        if (step.worldDelta.x !== 0 || step.worldDelta.z !== 0) {
            this.applyColliderDelta(step.worldDelta.x, step.worldDelta.z);
        }
    },

    syncPlayspaceToAvatar() {
        if (!avatarState.avatarBody || !viewerState.playerRig) return;

        const body = avatarState.avatarBody.translation();
        const local = headsetLocalPose();
        const yaw = viewerState.playerRig.rotation.y || 0;
        const origin = playspaceOriginFromAvatar(
            { x: body.x, y: body.y, z: body.z },
            local,
            yaw,
        );

        viewerState.playerRig.position.set(origin.x, body.y, origin.z);

        if (avatarState.avatarMesh && avatarState.avatarMesh.parent === viewerState.playerRig) {
            avatarState.avatarMesh.position.set(local.x, 0, local.z);
        }
    },

    syncAvatarYaw() {
        if (!avatarState.avatarMesh) return;
        const head = headsetWorldPose();
        const target = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), head.yaw);
        avatarState.avatarMesh.quaternion.slerp(target, 0.35);
    },

    getAvatarNetworkPose() {
        if (avatarState.avatarBody) {
            const body = avatarState.avatarBody.translation();
            const yaw = headsetWorldPose().yaw;
            const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
            return {
                position: { x: body.x, y: body.y, z: body.z },
                quaternion: { x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w },
            };
        }
        const rig = viewerState.playerRig;
        return {
            position: { x: rig?.position.x || 0, y: rig?.position.y || 0, z: rig?.position.z || 0 },
            quaternion: { x: 0, y: 0, z: 0, w: 1 },
        };
    },

    updateVRControllers(delta = 1 / 60) {
        this.lastDelta = delta;
        this.sampleActions();

        this.applyTurn();
        this.applyStickLocomotion(delta);
        this.applyRoomScale();
        this.syncPlayspaceToAvatar();
        this.syncAvatarYaw();

        const now = Date.now();
        if (now - (this.lastDebugTime || 0) > 500) {
            log.debug(`[VR-DEBUG] updateVRControllers - #controllers=${this.controllers.length}, presenting=${!!(viewerState.renderer.xr && viewerState.renderer.xr.isPresenting)}`);
            log.debug(`[VR-DEBUG] Left controller: connected=${this.controllerState.left.connected}, trigger=${this.controllerState.left.trigger.value.toFixed(2)}, grip=${this.controllerState.left.grip.pressed}`);
            log.debug(`[VR-DEBUG] Right controller: connected=${this.controllerState.right.connected}, trigger=${this.controllerState.right.trigger.value.toFixed(2)}, grip=${this.controllerState.right.grip.pressed}`);
            this.lastDebugTime = now;
        }

        if (this.locomotionSettings.teleportEnabled && this.teleportAimActive && this.teleportMarker) {
            const leftController = this.controllers.find(c => c.inputSource?.handedness === 'left');
            if (leftController) {
                this.teleportRaycaster.setFromXRController(leftController);
                const intersects = this.teleportRaycaster.intersectObjects(sceneObjects, true);

                if (intersects.length > 0) {
                    const intersection = intersects[0];
                    this.teleportMarker.position.copy(intersection.point);
                    this.teleportMarker.position.y += 0.02;
                    this.pendingTeleportPosition = intersection.point.clone();
                }
            }
        } else if (!shouldUseTeleport(this.locomotionSettings, this.lastFrame?.actions) && this.teleportMarker) {
            this.teleportMarker.visible = false;
        }
    },

    getControllerState(hand) {
        return this.controllerState[hand] || null;
    },

    isButtonJustPressed(hand, button, previousState) {
        const currentState = this.getControllerState(hand);
        if (!currentState) return false;

        const currentPressed = currentState[button]?.pressed || false;
        const previouslyPressed = previousState?.[button]?.pressed || false;

        return currentPressed && !previouslyPressed;
    },

    isButtonJustReleased(hand, button, previousState) {
        const currentState = this.getControllerState(hand);
        if (!currentState) return false;

        const currentPressed = currentState[button]?.pressed || false;
        const previouslyPressed = previousState?.[button]?.pressed || false;

        return !currentPressed && previouslyPressed;
    },

    getLocomotionSettings() {
        return { ...this.locomotionSettings };
    },

    setTurnMode(turnMode) {
        this.locomotionSettings = persistTurnMode(turnMode);
        return this.getLocomotionSettings();
    },

    setTeleportEnabled(enabled) {
        this.locomotionSettings = persistTeleportEnabled(enabled);
        if (!this.locomotionSettings.teleportEnabled) {
            this.teleportAimActive = false;
            this.isTeleporting = false;
            this.pendingTeleportPosition = null;
            if (this.teleportMarker) this.teleportMarker.visible = false;
        }
        return this.getLocomotionSettings();
    },

    saveLocomotionSettings(settings) {
        this.locomotionSettings = saveLocomotionSettings({ ...this.locomotionSettings, ...settings });
        return this.getLocomotionSettings();
    },

    debugControllerState() {
        this.sampleActions();
        log.debug('=== VR Controller State ===');
        log.debug('Left Controller:');
        log.debug(`  Connected: ${this.controllerState.left.connected}`);
        log.debug(`  Profile: ${this.controllerState.left.profile}`);
        log.debug(`  Trigger: value=${this.controllerState.left.trigger.value.toFixed(2)}, pressed=${this.controllerState.left.trigger.pressed}`);
        log.debug(`  Grip: pressed=${this.controllerState.left.grip.pressed}`);
        log.debug(`  Touchpad: touched=${this.controllerState.left.touchpad.touched}, pressed=${this.controllerState.left.touchpad.pressed}, x=${this.controllerState.left.touchpad.x.toFixed(2)}, y=${this.controllerState.left.touchpad.y.toFixed(2)}`);
        log.debug(`  Thumbstick: x=${this.controllerState.left.thumbstick.x.toFixed(2)}, y=${this.controllerState.left.thumbstick.y.toFixed(2)}, pressed=${this.controllerState.left.thumbstick.pressed}`);
        log.debug(`  Menu: pressed=${this.controllerState.left.menu.pressed}`);
        log.debug(`  Primary: pressed=${this.controllerState.left.primaryButton.pressed}`);
        log.debug(`  Secondary: pressed=${this.controllerState.left.secondaryButton.pressed}`);

        log.debug('Right Controller:');
        log.debug(`  Connected: ${this.controllerState.right.connected}`);
        log.debug(`  Profile: ${this.controllerState.right.profile}`);
        log.debug(`  Trigger: value=${this.controllerState.right.trigger.value.toFixed(2)}, pressed=${this.controllerState.right.trigger.pressed}`);
        log.debug(`  Grip: pressed=${this.controllerState.right.grip.pressed}`);
        log.debug(`  Touchpad: touched=${this.controllerState.right.touchpad.touched}, pressed=${this.controllerState.right.touchpad.pressed}, x=${this.controllerState.right.touchpad.x.toFixed(2)}, y=${this.controllerState.right.touchpad.y.toFixed(2)}`);
        log.debug(`  Thumbstick: x=${this.controllerState.right.thumbstick.x.toFixed(2)}, y=${this.controllerState.right.thumbstick.y.toFixed(2)}, pressed=${this.controllerState.right.thumbstick.pressed}`);
        log.debug(`  Menu: pressed=${this.controllerState.right.menu.pressed}`);
        log.debug(`  Primary: pressed=${this.controllerState.right.primaryButton.pressed}`);
        log.debug(`  Secondary: pressed=${this.controllerState.right.secondaryButton.pressed}`);
        log.debug('===========================');
    }
};
