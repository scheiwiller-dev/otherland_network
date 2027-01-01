import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { online } from '../network/peermesh.js';
import { vrManager } from '../vr/vrui.js';
import { setupTouchControls } from '../world/movement.js';
import { createLogger } from '../utils/logger.js';
import { CameraController, lookState } from './cameraController.js';
import { viewerState } from './sceneContext.js';
import { applySkyDome, loadAndApplyTreehouseEnvironment } from './environment.js';
import {
    CHARACTER_CONTROLLER_OFFSET,
    configureAvatarCharacterController,
} from '../avatars/avatarStep.js';

const log = createLogger('runtime/viewerInit');

/**
 * Initialize viewer.
 * @returns {Promise<*>}
 * Side effect: Mutates the Three.js or Rapier scene.
 */
export async function initViewer() {
    await RAPIER.init({});
    const gravity = new RAPIER.Vector3(0.0, -9.82, 0.0);
    viewerState.world = new RAPIER.World(gravity);

    log.debug('Using WebGLRenderer (WebGPU disabled for VR testing)');
    viewerState.renderer = new THREE.WebGLRenderer({ canvas: viewerState.canvas, antialias: true });
    if (viewerState.renderer.init) await viewerState.renderer.init();
    viewerState.renderer.setSize(window.innerWidth, window.innerHeight);
    viewerState.renderer.outputColorSpace = THREE.SRGBColorSpace;
    viewerState.renderer.shadowMap.enabled = true;
    viewerState.renderer.shadowMap.type = THREE.PCFShadowMap;

    viewerState.renderer.xr.enabled = true;
    viewerState.renderer.xr.setReferenceSpaceType('local-floor');

    viewerState.scene = new THREE.Scene();
    applySkyDome(viewerState.scene);

    if ('ontouchstart' in window) {
        log.debug('Touch device detected, setting up touch controls');
        setupTouchControls();
    }

    viewerState.playerRig = new THREE.Group();
    viewerState.playerRig.name = 'playerRig';
    viewerState.scene.add(viewerState.playerRig);

    vrManager.initVRControllers();

    viewerState.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    viewerState.camera.position.set(0, 1, -2.5);
    viewerState.camera.near = 0.05;
    viewerState.camera.updateProjectionMatrix();
    viewerState.scene.add(viewerState.camera);

    viewerState.eventQueue = new RAPIER.EventQueue(true);

    viewerState.characterController = viewerState.world.createCharacterController(CHARACTER_CONTROLLER_OFFSET);
    configureAvatarCharacterController(viewerState.characterController);

    viewerState.controls = await new PointerLockControls(viewerState.camera, viewerState.renderer.domElement);

    viewerState.controls.domElement.ownerDocument.onmousemove = function(event) {
        if (!viewerState.controls.isLocked) return;
        const movementX = event.movementX || event.mozMovementX || event.webkitMovementX || 0;
        const movementY = event.movementY || event.mozMovementY || event.webkitMovementY || 0;
        lookState.yaw -= movementX * 0.002;
        lookState.pitch -= movementY * 0.002;
        lookState.pitch = Math.max(lookState.minPitch, Math.min(lookState.maxPitch, lookState.pitch));
        const euler = new THREE.Euler(lookState.pitch, lookState.yaw, 0, 'YXZ');
        viewerState.camera.quaternion.setFromEuler(euler);
    };

    const ambientLight = new THREE.AmbientLight(0xffffff, 1.0);
    viewerState.scene.add(ambientLight);
    viewerState.ambientLight = ambientLight;

    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0);
    directionalLight.position.set(1, 1, 1);
    viewerState.scene.add(directionalLight);
    viewerState.sunLight = directionalLight;
    loadAndApplyTreehouseEnvironment();

    viewerState.cameraController = new CameraController(viewerState.camera, null);

    window.addEventListener('resize', () => {
        if (viewerState.sceneEditorActive) {
            import('../editor/chrome.js').then(({ syncEditorViewport }) => syncEditorViewport()).catch(() => {});
            return;
        }
        viewerState.camera.aspect = window.innerWidth / window.innerHeight;
        viewerState.camera.updateProjectionMatrix();
        viewerState.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    const miniMapCanvas = document.getElementById('mini-map-canvas');
    viewerState.miniMapRenderer = new THREE.WebGLRenderer({ canvas: miniMapCanvas, antialias: true });
    viewerState.miniMapRenderer.setSize(200, 200);

    const zoom = 25;
    viewerState.miniMapCamera = new THREE.OrthographicCamera(-zoom, zoom, zoom, -zoom, 0.1, 200);
    viewerState.miniMapCamera.position.set(0, 2.5, 0);
    viewerState.miniMapCamera.lookAt(0, 0, 0);

    const indicatorGeometry = new THREE.SphereGeometry(0.5, 8, 8);
    const indicatorMaterial = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    viewerState.playerIndicator = new THREE.Mesh(indicatorGeometry, indicatorMaterial);
    viewerState.playerIndicator.layers.set(1);
    viewerState.scene.add(viewerState.playerIndicator);

    viewerState.camera.layers.set(0);
    viewerState.miniMapCamera.layers.enable(0);
    viewerState.miniMapCamera.layers.enable(1);

    const onlineParams = new Proxy(new URLSearchParams(window.location.search), {
        get: (searchParams, prop) => searchParams.get(prop),
    });
    if (onlineParams.standalone) {
        document.body.requestFullscreen();
    }
    log.debug("Detecting quick connect ...");
    if (onlineParams.peerId) {
        online.remoteID = onlineParams.peerId;
        log.debug('Found, Remote ID:', online.remoteID);
        online.quickConnect = true;
        const invite = document.getElementById("quick-connect-invitation");
        if (invite) invite.style.display = "none";
        const host = document.getElementById('treehouse-invite-host');
        if (host) {
            const peerId = String(online.remoteID || '');
            const shortId = peerId.length > 12 ? `${peerId.slice(0, 8)}…` : peerId;
            host.textContent = shortId ? `Host peer ${shortId}` : 'A friend invited you to their TreeHouse.';
        }
        import('../ui/worldLists.js').then(({ renderWorldLists }) => renderWorldLists()).catch(() => {});
    }
}
