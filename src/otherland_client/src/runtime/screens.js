/**
 * In-world web and video screens. Media loads in each visitor browser;
 * only lightweight metadata is stored and synced.
 */
import * as THREE from 'three';
import { createLogger } from '../utils/logger.js';
import {
    cloneScreenDefinition,
    normalizeScreenDefinition,
    serializeScreen,
    serializeScreenList,
    sizeForAspect,
} from '../screens/definition.js';
import { resolvePlaybackUrl, validateScreenUrl } from '../screens/url.js';
import { lifecycleAction, nextScreenActive, screenDistance } from '../screens/lifecycle.js';
import {
    createScreenVideoElement,
    createVideoTexture,
    disposeScreenVideo,
    pauseScreenVideo,
    playScreenVideo,
} from '../screens/videoSurface.js';
import {
    createCss3dRenderer,
    createCss3dScene,
    createCss3dScreenObject,
    createScreenIframe,
    resizeCss3dRenderer,
    setCss3dVisible,
    setIframeInteractive,
    syncCss3dObject,
} from '../screens/css3dOverlay.js';
import { makeFallbackTexture } from '../screens/fallback.js';
import { loadScreensForNode, persistScreensForNode, screensForPeerSync } from '../screens/persist.js';

const log = createLogger('runtime/screens');

function disposeObject(root) {
    if (!root) return;
    root.traverse?.((child) => {
        child.geometry?.dispose?.();
        const material = child.material;
        if (Array.isArray(material)) material.forEach((entry) => entry?.dispose?.());
        else material?.dispose?.();
        if (material?.map && !material.map.isVideoTexture) material.map.dispose?.();
    });
}

function makeBezel(width, height) {
    const frame = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.08, height + 0.08, 0.05),
        new THREE.MeshStandardMaterial({ color: 0x1a242c, metalness: 0.35, roughness: 0.45 }),
    );
    frame.position.z = -0.03;
    frame.userData.isScreenPart = true;
    return frame;
}

function makeSurface(width, height) {
    const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.MeshBasicMaterial({ color: 0x071014 }),
    );
    mesh.userData.isScreenPart = true;
    mesh.userData.isScreenSurface = true;
    return mesh;
}

function makeOccluder(width, height) {
    const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.MeshBasicMaterial({
            colorWrite: false,
            depthWrite: true,
        }),
    );
    mesh.position.z = 0.001;
    mesh.userData.isScreenPart = true;
    mesh.userData.isScreenOccluder = true;
    return mesh;
}

/**
 * Screen Plane helper.
 */
export class ScreenPlane {
    constructor(definition) {
        this.definition = normalizeScreenDefinition(definition);
        this.group = new THREE.Group();
        this.group.userData.isScreen = true;
        this.group.userData.screenId = this.definition.id;
        this.surface = null;
        this.bezel = null;
        this.occluder = null;
        this.video = null;
        this.videoTexture = null;
        this.iframe = null;
        this.cssObject = null;
        this.fallbackTexture = null;
        this.active = false;
        this.activating = false;
        this.localMuted = this.definition.muted;
        this.localPaused = false;
        this.status = 'idle';
        this.rebuild();
        this.applyPose();
    }

    get id() {
        return this.definition.id;
    }

    applyPose() {
        this.group.position.set(...this.definition.position);
        this.group.rotation.set(...this.definition.rotation);
        this.group.scale.set(...this.definition.scale);
        this.group.updateMatrixWorld(true);
    }

    setDefinition(patch = {}) {
        const next = normalizeScreenDefinition({ ...this.definition, ...patch, id: this.definition.id });
        const aspectChanged = next.aspect !== this.definition.aspect
            || next.width !== this.definition.width
            || next.height !== this.definition.height;
        const mediaChanged = next.url !== this.definition.url
            || next.mode !== this.definition.mode
            || next.loop !== this.definition.loop
            || next.muted !== this.definition.muted
            || next.autoplay !== this.definition.autoplay;
        this.definition = next;
        if (aspectChanged) this.rebuild();
        this.applyPose();
        if (mediaChanged) {
            this.active = false;
            this.unloadMedia();
        }
        if (this.cssObject?.element) setIframeInteractive(this.cssObject.element, this.definition.interactive);
        return this.definition;
    }

    rebuild() {
        this.active = false;
        this.unloadMedia();
        while (this.group.children.length) {
            const child = this.group.children[0];
            this.group.remove(child);
            disposeObject(child);
        }
        const size = sizeForAspect(this.definition.aspect);
        this.definition.width = size.width;
        this.definition.height = size.height;
        this.bezel = makeBezel(size.width, size.height);
        this.surface = makeSurface(size.width, size.height);
        this.occluder = makeOccluder(size.width, size.height);
        this.group.add(this.bezel);
        this.group.add(this.surface);
        this.group.add(this.occluder);
        this.showFallback('Ready');
    }

    showFallback(message) {
        this.fallbackTexture?.dispose?.();
        this.fallbackTexture = makeFallbackTexture({
            title: this.definition.title || 'Screen',
            message,
            action: 'Open link',
        });
        if (this.surface && this.fallbackTexture) {
            this.surface.material.map = this.fallbackTexture;
            this.surface.material.color.set(0xffffff);
            this.surface.material.needsUpdate = true;
        }
        this.status = message;
    }

    playbackInfo() {
        return resolvePlaybackUrl(this.definition.url, this.definition.mode, {
            autoplay: this.definition.autoplay,
            muted: this.definition.muted,
            loop: this.definition.loop,
        });
    }

    async activate({ xrPresenting = false, cssScene = null } = {}) {
        if (this.activating) return;
        this.activating = true;
        try {
            await this.activateNow({ xrPresenting, cssScene });
        } finally {
            this.activating = false;
        }
    }

    async activateNow({ xrPresenting = false, cssScene = null } = {}) {
        const info = this.playbackInfo();
        if (info.kind === 'invalid') {
            this.showFallback(info.error || 'Set a valid https URL');
            this.active = false;
            return;
        }
        this.active = true;
        if (info.playback === 'video') {
            await this.activateVideo();
            return;
        }
        if (xrPresenting) {
            this.showFallback('Web pages open on desktop. Use Open link.');
            this.detachCss();
            return;
        }
        this.activateWebpage(info, cssScene);
    }

    async activateVideo() {
        this.detachCss();
        if (!this.video) {
            this.video = createScreenVideoElement(this.definition);
            if (!this.video) {
                this.showFallback('Video is unavailable in this browser');
                return;
            }
            this.video.muted = this.localMuted;
            this.video.addEventListener('error', () => {
                this.showFallback('Video playback failed');
            });
            this.videoTexture = createVideoTexture(this.video);
            if (this.surface && this.videoTexture) {
                this.surface.material.map = this.videoTexture;
                this.surface.material.color.set(0xffffff);
                this.surface.material.needsUpdate = true;
            }
        }
        if (this.localPaused) {
            pauseScreenVideo(this.video);
            this.status = 'Paused';
            return;
        }
        const played = this.definition.autoplay ? await playScreenVideo(this.video) : true;
        this.status = played ? 'Playing' : 'Click Unmute or Play';
        if (!played) this.showFallback('Press Play to start this video');
        else if (this.surface && this.videoTexture) {
            this.surface.material.map = this.videoTexture;
            this.surface.material.needsUpdate = true;
        }
    }

    activateWebpage(info, cssScene) {
        if (this.iframe && this.cssObject) {
            this.cssObject.visible = true;
            if (cssScene && this.cssObject.parent !== cssScene) cssScene.add(this.cssObject);
            syncCss3dObject(this.cssObject, this.group);
            this.status = 'Live';
            return;
        }
        this.iframe = createScreenIframe(this.definition, info.displayUrl);
        if (!this.iframe) {
            this.showFallback('This browser cannot embed the page');
            return;
        }
        this.iframe.addEventListener('error', () => {
            this.showFallback('This site blocked embedding');
        });
        this.cssObject = createCss3dScreenObject(this.iframe, this.definition);
        if (cssScene) cssScene.add(this.cssObject);
        syncCss3dObject(this.cssObject, this.group);
        this.showFallback(this.definition.title || 'Loading page…');
        this.status = 'Live';
    }

    suspend(action = 'unload') {
        this.active = false;
        if (action === 'pause') {
            pauseScreenVideo(this.video);
            this.status = 'Paused (far)';
            return;
        }
        this.unloadMedia();
        this.showFallback('Out of range');
    }

    detachCss() {
        if (this.cssObject?.parent) this.cssObject.parent.remove(this.cssObject);
        if (this.iframe?.parentNode) this.iframe.parentNode.removeChild(this.iframe);
        this.cssObject = null;
        this.iframe = null;
    }

    unloadMedia() {
        disposeScreenVideo(this.video, this.videoTexture);
        this.video = null;
        this.videoTexture = null;
        this.detachCss();
    }

    setLocalMuted(muted) {
        this.localMuted = Boolean(muted);
        if (this.video) this.video.muted = this.localMuted;
    }

    togglePaused() {
        this.localPaused = !this.localPaused;
        if (!this.video) return this.localPaused;
        if (this.localPaused) pauseScreenVideo(this.video);
        else playScreenVideo(this.video);
        return this.localPaused;
    }

    syncCss() {
        if (this.cssObject) syncCss3dObject(this.cssObject, this.group);
    }

    dispose() {
        this.unloadMedia();
        this.fallbackTexture?.dispose?.();
        disposeObject(this.group);
        this.group.parent?.remove(this.group);
    }
}

/**
 * Screen Manager helper.
 */
export class ScreenManager {
    constructor({
        scene = null,
        persist = true,
        storage = globalThis.localStorage,
    } = {}) {
        this.scene = scene;
        this.persistEnabled = persist;
        this.storage = storage;
        this.screens = new Map();
        this.cssRenderer = null;
        this.cssScene = createCss3dScene();
        this.interactiveScreenId = null;
    }

    attach({ scene, renderer } = {}) {
        if (scene) this.scene = scene;
        if (renderer && typeof window !== 'undefined') {
            if (!this.cssRenderer) this.cssRenderer = createCss3dRenderer();
            if (this.cssRenderer) {
                resizeCss3dRenderer(this.cssRenderer, window.innerWidth, window.innerHeight);
            }
        }
        for (const screen of this.screens.values()) {
            if (this.scene && screen.group.parent !== this.scene) this.scene.add(screen.group);
        }
    }

    definitions() {
        return [...this.screens.values()].map((screen) => serializeScreen(screen));
    }

    load(definitions = []) {
        this.clear();
        for (const raw of definitions || []) this.addScreen(raw);
        return this.definitions();
    }

    addScreen(definition) {
        const screen = new ScreenPlane(definition);
        this.screens.set(screen.id, screen);
        if (this.scene) this.scene.add(screen.group);
        return screen;
    }

    getScreen(id) {
        return this.screens.get(id) || null;
    }

    updateScreen(id, patch) {
        const screen = this.screens.get(id);
        if (!screen) return null;
        screen.setDefinition(patch);
        return screen;
    }

    updateScreenPose(id, pose = {}) {
        return this.updateScreen(id, pose);
    }

    removeScreen(id) {
        const screen = this.screens.get(id);
        if (!screen) return false;
        screen.dispose();
        this.screens.delete(id);
        if (this.interactiveScreenId === id) this.interactiveScreenId = null;
        return true;
    }

    clear() {
        for (const screen of this.screens.values()) screen.dispose();
        this.screens.clear();
        this.interactiveScreenId = null;
    }

    selectableMeshes() {
        return [...this.screens.values()].map((screen) => screen.group);
    }

    findScreenRoot(object) {
        let current = object;
        while (current) {
            if (current.userData?.isScreen) return current;
            current = current.parent;
        }
        return null;
    }

    setInteractive(id, enabled) {
        this.interactiveScreenId = enabled ? id : null;
        for (const screen of this.screens.values()) {
            const on = Boolean(enabled) && screen.id === id;
            if (screen.iframe) setIframeInteractive(screen.iframe, on);
        }
    }

    nearest(cameraPosition, maxDistance = 4) {
        let nearest = null;
        let best = maxDistance;
        for (const screen of this.screens.values()) {
            const dist = screenDistance(cameraPosition, screen.group.position);
            if (dist < best) {
                best = dist;
                nearest = screen;
            }
        }
        return nearest;
    }

    async update(cameraPosition, { xrPresenting = false } = {}) {
        for (const screen of this.screens.values()) {
            const distance = screenDistance(cameraPosition, screen.group.position);
            const active = nextScreenActive({
                distance,
                viewDistance: screen.definition.viewDistance,
                currentlyActive: screen.active,
            });
            const info = screen.playbackInfo();
            const action = lifecycleAction({
                active,
                playback: info.playback,
                xrPresenting,
            });
            if (action === 'play' || action === 'fallback') {
                const missingVideo = info.playback === 'video' && !screen.video;
                const missingPage = info.playback !== 'video' && action === 'play' && !screen.cssObject;
                if (!screen.active || missingVideo || missingPage || (action === 'fallback' && screen.cssObject)) {
                    await screen.activate({ xrPresenting: action === 'fallback', cssScene: this.cssScene });
                } else {
                    screen.syncCss();
                }
            } else if (screen.active || screen.video || screen.iframe) {
                screen.suspend(action);
            }
        }
    }

    renderCss(camera, { xrPresenting = false } = {}) {
        if (!this.cssRenderer || !camera) return;
        const show = !xrPresenting && [...this.screens.values()].some((screen) => screen.cssObject);
        setCss3dVisible(this.cssRenderer, show);
        if (!show) return;
        for (const screen of this.screens.values()) screen.syncCss();
        this.cssRenderer.render(this.cssScene, camera);
    }
}

async function runtimeModules() {
    const [{ viewerState }, { nodeSettings }, { getUserNodeActor }, { online }] = await Promise.all([
        import('./sceneContext.js'),
        import('./nodeState.js'),
        import('../nodes/nodeManager.js'),
        import('../network/peermesh.js'),
    ]);
    return { viewerState, nodeSettings, getUserNodeActor, online };
}

export const screenRuntime = {
    manager: null,
    modules: null,
    visitorMuted: true,

    async ensureModules() {
        if (!this.modules) this.modules = await runtimeModules();
        this.bindPeerSync(this.modules.online);
        return this.modules;
    },

    ensure() {
        if (!this.manager) this.manager = new ScreenManager();
        const viewerState = this.modules?.viewerState;
        if (viewerState) {
            this.manager.attach({
                scene: viewerState.scene,
                renderer: viewerState.renderer,
            });
        }
        return this.manager;
    },

    definitions() {
        return this.manager?.definitions?.() || [];
    },

    async persist({ broadcast = true } = {}) {
        const modules = await this.ensureModules();
        const manager = this.ensure();
        const result = await persistScreensForNode(manager.definitions(), {
            nodeType: modules.nodeSettings.nodeType,
            canBuild: modules.nodeSettings.canBuild,
            getActor: modules.getUserNodeActor,
        });
        if (broadcast && modules.online?.isHosting) {
            modules.online.send('screenlist', screensForPeerSync(manager.definitions()));
        }
        if (!result.ok) log.warn('Screen persist failed:', result.error);
        return result;
    },

    async syncWorld() {
        const modules = await this.ensureModules();
        const manager = this.ensure();
        const definitions = await loadScreensForNode({
            nodeType: modules.nodeSettings.nodeType,
            peerScreens: modules.online?.screens || [],
            getActor: modules.getUserNodeActor,
        });
        manager.load(definitions);
        this.bindPeerSync(modules.online);
        return manager;
    },

    bindPeerSync(online) {
        if (!online || online.screenSyncBound) return;
        online.screenSyncBound = true;
        online.getHostScreens = () => {
            if (this.manager) return screensForPeerSync(this.manager.definitions());
            return screensForPeerSync(online.screens || []);
        };
        online.onScreenList = (list) => {
            online.screens = screensForPeerSync(list);
            if (this.manager && (online.isJoined || this.modules?.nodeSettings?.nodeType === 1)) {
                this.manager.load(online.screens);
            }
        };
    },

    async applyRemoteList(list) {
        const modules = await this.ensureModules();
        modules.online.screens = screensForPeerSync(list);
        this.ensure().load(modules.online.screens);
    },

    updateFromViewer() {
        if (!this.modules?.viewerState?.scene || !this.modules?.viewerState?.camera) {
            this.ensureModules().then(() => this.ensure());
            return;
        }
        const manager = this.ensure();
        const renderer = this.modules.viewerState.renderer;
        const xrPresenting = Boolean(renderer?.xr?.isPresenting);
        const camera = xrPresenting ? renderer.xr.getCamera(this.modules.viewerState.camera) : this.modules.viewerState.camera;
        manager.update(camera.position, { xrPresenting });
        this.refreshVisitorHud(camera, xrPresenting);
    },

    renderAfterMainPass() {
        if (!this.manager || !this.modules?.viewerState) return;
        const renderer = this.modules.viewerState.renderer;
        const xrPresenting = Boolean(renderer?.xr?.isPresenting);
        const camera = xrPresenting ? renderer.xr.getCamera(this.modules.viewerState.camera) : this.modules.viewerState.camera;
        this.manager.renderCss(camera, { xrPresenting });
    },

    refreshVisitorHud(camera, xrPresenting) {
        const hud = typeof document === 'undefined' ? null : document.getElementById('screen-visitor-hud');
        if (!hud) return;
        const editorActive = Boolean(this.modules?.viewerState?.sceneEditorActive);
        const nearest = !editorActive && camera ? this.manager.nearest(camera.position, 5) : null;
        hud.classList.toggle('hidden', !nearest);
        hud.style.display = nearest ? 'flex' : 'none';
        if (!nearest) return;
        hud.dataset.screenId = nearest.id;
        const title = hud.querySelector('[data-screen-title]');
        if (title) title.textContent = nearest.definition.title || nearest.definition.url || 'Screen';
        const muteBtn = hud.querySelector('[data-screen-mute]');
        const pauseBtn = hud.querySelector('[data-screen-pause]');
        const interactBtn = hud.querySelector('[data-screen-interact]');
        const info = nearest.playbackInfo();
        if (muteBtn) muteBtn.style.display = info.playback === 'video' ? 'inline-block' : 'none';
        if (pauseBtn) pauseBtn.style.display = info.playback === 'video' ? 'inline-block' : 'none';
        if (interactBtn) {
            const canInteract = (info.playback === 'iframe' || info.playback === 'embed') && !xrPresenting;
            interactBtn.style.display = canInteract ? 'inline-block' : 'none';
            interactBtn.textContent = this.manager.interactiveScreenId === nearest.id ? 'Release mouse' : 'Interact';
        }
        const releaseBtn = hud.querySelector('[data-screen-release]');
        if (releaseBtn) {
            releaseBtn.style.display = this.manager.interactiveScreenId === nearest.id ? 'inline-block' : 'none';
        }
        if (muteBtn) muteBtn.textContent = nearest.localMuted ? 'Unmute' : 'Mute';
        if (pauseBtn) pauseBtn.textContent = nearest.localPaused ? 'Play' : 'Pause';
    },

    currentVisitorScreen() {
        const hud = typeof document === 'undefined' ? null : document.getElementById('screen-visitor-hud');
        const id = hud?.dataset?.screenId;
        return id ? this.manager?.getScreen(id) : null;
    },

    toggleVisitorMute() {
        const screen = this.currentVisitorScreen();
        if (!screen) return;
        screen.setLocalMuted(!screen.localMuted);
    },

    toggleVisitorPause() {
        this.currentVisitorScreen()?.togglePaused();
    },

    toggleVisitorInteract() {
        const screen = this.currentVisitorScreen();
        if (!screen || !this.manager) return;
        const enable = this.manager.interactiveScreenId !== screen.id;
        this.manager.setInteractive(screen.id, enable);
        const viewerState = this.modules?.viewerState;
        if (enable && viewerState?.controls?.isLocked) viewerState.controls.unlock();
    },

    openVisitorLink() {
        const screen = this.currentVisitorScreen();
        const url = screen?.definition?.url;
        const checked = validateScreenUrl(url);
        if (!checked.ok) return;
        if (typeof window !== 'undefined') window.open(checked.url, '_blank', 'noopener,noreferrer');
    },

    placeInFrontOfCamera(definition = {}) {
        const camera = this.modules?.viewerState?.camera;
        const position = camera
            ? [camera.position.x, Math.max(1.2, camera.position.y), camera.position.z]
            : [0, 1.4, 0];
        if (camera) {
            const direction = new THREE.Vector3();
            camera.getWorldDirection(direction);
            position[0] += direction.x * 3;
            position[1] += direction.y * 3;
            position[2] += direction.z * 3;
            const yaw = Math.atan2(direction.x, direction.z);
            definition = {
                ...definition,
                position,
                rotation: [0, yaw + Math.PI, 0],
            };
        } else {
            definition = { ...definition, position };
        }
        return this.ensure().addScreen(definition);
    },

    snapshot(id) {
        const screen = this.manager?.getScreen(id);
        return screen ? cloneScreenDefinition(screen) : null;
    },
};

export { serializeScreenList, validateScreenUrl };
