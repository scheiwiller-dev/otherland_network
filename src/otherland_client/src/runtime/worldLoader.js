import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { khetController } from '../khet/controller.js';
import { loadKhet } from '../khet/load.js';
import { avatarState } from '../avatar.js';
import { online } from '../peermesh.js';
import { nodeSettings } from './nodeState.js';
import { createLogger } from '../utils/logger.js';
import { animationMixers, khetState, sceneObjects, viewerState } from './sceneContext.js';

const log = createLogger('runtime/worldLoader');

export const worldController = {
    loadedKhets: new Map(),
    fallbackGround: null,

    async syncWithNode(params) {
        try {
            log.debug(`Node Type is ${nodeSettings.nodeType}`);

            await khetController.loadAllKhets();
            const nodeKhetIds = new Set(Object.keys(khetController.khets));
            log.debug(`Target node has ${nodeKhetIds.size} Khets`);

            const loadedKhetIds = new Set(this.loadedKhets.keys());
            log.debug(`Current node has ${loadedKhetIds.size} Khets`);

            const toLoad = [...nodeKhetIds].filter(id => !loadedKhetIds.has(id));
            log.debug('Khets to load:', toLoad);

            const toUnload = [...loadedKhetIds].filter(id => !nodeKhetIds.has(id));
            log.debug('Khets to unload:', toUnload);

            for (const khetId of toLoad) {
                const khet = khetController.khets[khetId];
                if (khet && khet.khetType !== 'Avatar') {
                    await this.loadKhet(khetId, params);
                }
            }

            for (const khetId of toUnload) {
                this.unloadKhet(khetId, params.scene, params.world);
            }

            log.debug(`Synced with node: loaded ${toLoad.length}, unloaded ${toUnload.length} Khets`);
        } catch (error) {
            log.error('Error syncing with node:', error);
        }
    },

    async loadKhet(khetId, params) {
        if (this.loadedKhets.has(khetId)) {
            log.debug(`Khet ${khetId} already loaded`);
            return this.loadedKhets.get(khetId);
        }
        const { mesh, body, isAvatar } = await loadKhet(khetId, params);
        this.loadedKhets.set(khetId, { mesh, body, isAvatar });
        return { mesh, body, isAvatar };
    },

    unloadKhet(khetId, scene, world) {
        const khet = this.loadedKhets.get(khetId);
        if (khet) {
            if (khet.mesh) {
                const parent = khet.mesh.parent;
                if (parent) {
                    parent.remove(khet.mesh);
                } else {
                    scene.remove(khet.mesh);
                }
                khet.mesh.userData.body = null;
            }
            if (khet.body) world.removeRigidBody(khet.body);
            this.loadedKhets.delete(khetId);
            if (this.currentAvatarId === khetId) {
                this.currentAvatarId = null;
            }
            if (khet.isAvatar) {
                avatarState.setAvatarBody(null);
                avatarState.setAvatarMesh(null);
                avatarState.setSelectedAvatarId(null);
            }
        }
    },

    clearAllKhets(scene, world) {
        for (const khet of this.loadedKhets.values()) {
            if (khet.mesh) {
                const parent = khet.mesh.parent;
                if (parent) {
                    parent.remove(khet.mesh);
                } else {
                    scene.remove(khet.mesh);
                }
                khet.mesh.userData.body = null;
            }
            if (khet.body) world.removeRigidBody(khet.body);
        }
        this.loadedKhets.clear();
        avatarState.setAvatarBody(null);
        avatarState.setAvatarMesh(null);
        avatarState.setSelectedAvatarId(null);
        this.unloadFallbackGround(scene, world);
    },

    unloadFallbackGround(scene = viewerState.scene, world = viewerState.world) {
        if (this.fallbackGround) {
            const { mesh, body } = this.fallbackGround;
            if (mesh) {
                scene.remove(mesh);
                if (mesh.userData) {
                    mesh.userData.body = null;
                }
            }
            if (body) {
                world.removeRigidBody(body);
            }
            const index = sceneObjects.indexOf(mesh);
            if (index !== -1) {
                sceneObjects.splice(index, 1);
            }
            this.fallbackGround = null;
            log.debug('Unloaded fallback ground plane');
        }
    },

    async loadScene(params, nodeSettings) {
        params.sceneObjects.length = 0;
        params.animationMixers.length = 0;
        params.khetState.executors.length = 0;

        this.unloadFallbackGround(params.scene, params.world);

        await worldController.syncWithNode(params);

        if (!Object.values(khetController.khets).some(khet => khet.khetType === 'SceneObject') && nodeSettings.groundPlane) {
            await this.loadFallbackGround(nodeSettings);
        }

        await this.loadAvatarObject(params);

        await online.loadRemoteAvatars();
    },

    async setAvatar(newAvatarId, params) {
        const currentAvatarId = avatarState.getSelectedAvatarId();

        if (currentAvatarId && currentAvatarId !== newAvatarId) {
            await this.unloadKhet(currentAvatarId, viewerState.scene, viewerState.world);
        }
        const { mesh, body, isAvatar } = await this.loadKhet(newAvatarId, params);
        if (isAvatar && mesh) {
            avatarState.setSelectedAvatarId(newAvatarId);
            avatarState.setAvatarBody(body);
            avatarState.setAvatarMesh(mesh);
            viewerState.cameraController.setTarget(mesh);
        } else {
            log.warn(`Khet ${newAvatarId} is not an avatar`);
        }
    },

    async loadAvatarObject({ scene, sceneObjects, world, animationMixers, khetState }) {
        const avatarId = avatarState.getSelectedAvatarId();
        log.debug("Avatar ID: " + avatarId);
        if (avatarId) {
            await worldController.setAvatar(avatarId, { scene, sceneObjects, world, animationMixers, khetState });
        } else {
            log.debug("Avatar gets selected automatically");
            const avatars = khetController.getAvatars();
            if (avatars.length > 0) {
                const avatarId = avatars[0].khetId;
                avatarState.setSelectedAvatarId(avatarId);

                if (online.connected) {
                    online.send("avatar", avatarId);
                }

                await worldController.setAvatar(avatarId, { scene, sceneObjects, world, animationMixers, khetState });
            } else {
                log.warn("No avatars available to select automatically.");
                avatarState.setAvatarBody(null);
                avatarState.setAvatarMesh(null);
            }
        }
    },

    async loadFallbackGround(nodeSettings) {
        const size = nodeSettings.groundPlaneSize || 100;
        const color = nodeSettings.groundPlaneColor || 0x555555;

        const rigidBodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.1, 0);
        const groundBody = viewerState.world.createRigidBody(rigidBodyDesc);
        const colliderDesc = RAPIER.ColliderDesc.cuboid(size / 2, 0.1, size / 2)
            .setFriction(0.3)
            .setRestitution(0.0);
        viewerState.world.createCollider(colliderDesc, groundBody);
        groundBody.userData = { type: 'sceneObject' };

        const groundGeometry = new THREE.BoxGeometry(size, 0.1, size);
        const groundMaterialVisual = new THREE.MeshLambertMaterial({ color: color });
        const groundPlane = new THREE.Mesh(groundGeometry, groundMaterialVisual);
        groundPlane.position.y = -0.05;
        groundPlane.userData = { body: groundBody };
        viewerState.scene.add(groundPlane);
        sceneObjects.push(groundPlane);
        this.fallbackGround = { mesh: groundPlane, body: groundBody };
        log.debug('Loaded fallback ground plane');
    }
};

export { animationMixers, khetState, sceneObjects };
