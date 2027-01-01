/**
 * Mobile Portal Gun runtime: equip, aim, deploy, despawn, and PeerJS spawn/despawn sync.
 * Mobile portals are session-only and are never written to TreeHouse or canister persist.
 */
import * as THREE from 'three';
import { serializePortal } from './definition.js';
import { readPlayerPoseSync } from './crossing.js';

export const mobileGunRuntime = {
    bindLiveInput() {
        if (this.inputBound || typeof window === 'undefined') return;
        this.inputBound = true;
        window.addEventListener('keydown', (event) => {
            if (typeof event.key !== 'string' || event.key.toLowerCase() !== 'p' || event.repeat) return;
            if (this.modules?.viewerState?.sceneEditorActive) return;
            const tag = event.target?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            this.togglePortalGun();
        });
        document.getElementById('mobile-portal-btn')?.addEventListener('click', async () => {
            const { unlockPointerForChat } = await import('../ui/gameMenu.js');
            unlockPointerForChat();
            this.togglePortalGun();
        });
        document.getElementById('portal-gun-dial')?.addEventListener('click', () => {
            this.chooseGunDestination();
        });
        document.getElementById('portal-gun-deploy')?.addEventListener('click', () => {
            this.firePortalGun();
        });
        document.getElementById('portal-gun-close')?.addEventListener('click', () => {
            this.closeNearbyMobilePortal();
        });
        document.getElementById('portal-gun-fire')?.addEventListener('click', (event) => {
            event.preventDefault();
            this.firePortalGun();
        });
        const canvas = document.getElementById('canvas');
        canvas?.addEventListener('pointerdown', (event) => {
            if (event.button !== 0 || !this.gunState?.equipped) return;
            if (this.modules?.viewerState?.sceneEditorActive) return;
            if (!document.pointerLockElement && event.pointerType !== 'touch') return;
            this.firePortalGun();
        });
    },

    gun() {
        if (!this.gunState) {
            this.gunState = { equipped: false, destination: null };
        }
        return this.gunState;
    },

    showGunHint(text) {
        import('../ui/actionHints.js').then(({ showActionToast }) => {
            showActionToast(text);
        }).catch(() => {});
    },

    refreshGunHud() {
        const chip = document.getElementById('portal-gun-chip');
        const fire = document.getElementById('portal-gun-fire');
        const state = this.gun();
        if (chip) {
            chip.classList.toggle('hidden', !state.equipped);
            const label = chip.querySelector('[data-gun-dest]');
            if (label) label.textContent = state.destination?.name || 'Select Destination';
        }
        const touch = typeof window !== 'undefined' && 'ontouchstart' in window;
        if (fire) fire.classList.toggle('hidden', !state.equipped || !touch);
        const button = document.getElementById('mobile-portal-btn');
        if (button) button.textContent = state.equipped ? 'Stow' : 'Portal';
    },

    async togglePortalGun() {
        const modules = await this.ensureModules();
        const { canDeployMobilePortal } = await import('./directory.js');
        const { togglePortalGun } = await import('./portalGun.js');
        const { user } = await import('../runtime/userState.js');
        if (modules.viewerState?.sceneEditorActive) return this.gun();
        const guest = user.getUserPrincipal?.() === '2vxsx-fae';
        const next = togglePortalGun(this.gun(), {
            canInteract: modules.nodeSettings.canInteract && !guest,
        });
        if (next.blocked) {
            this.showGunHint('Guests cannot deploy a mobile portal.');
            this.gunState = { equipped: false, destination: this.gun().destination };
            this.syncGunVisuals();
            this.refreshGunHud();
            return this.gunState;
        }
        this.gunState = { equipped: next.equipped, destination: this.gun().destination };
        this.syncGunVisuals();
        this.refreshGunHud();
        return this.gunState;
    },

    async chooseGunDestination() {
        const { openPortalDialer } = await import('./dialer.js');
        const { armPortalGun } = await import('./portalGun.js');
        const entry = await openPortalDialer({ title: 'Portal Gun Destination', offerDeploy: true });
        if (!entry) return null;
        this.gunState = armPortalGun(this.gun(), entry);
        this.syncGunVisuals();
        this.refreshGunHud();
        return entry;
    },

    syncGunVisuals() {
        const modules = this.modules;
        const scene = modules?.viewerState?.scene;
        const camera = modules?.viewerState?.camera;
        const avatar = modules?.avatarState?.avatarMesh;
        if (!scene || !camera) return;
        if (!this.gun().equipped) {
            this.hideGunVisuals();
            return;
        }
        if (!this.gunView) {
            if (this.gunLoading) return;
            this.gunLoading = true;
            import('./portalGunVisual.js').then(({ createPortalGunMesh }) => {
                this.gunLoading = false;
                if (!this.gun().equipped) return;
                this.gunView = createPortalGunMesh();
                this.gunHand = createPortalGunMesh();
                this.placeGunVisuals();
            }).catch(() => {});
            return;
        }
        this.placeGunVisuals();
    },

    hideGunVisuals() {
        const roots = [this.gunView, this.gunHand];
        const camera = this.modules?.viewerState?.camera;
        const avatar = this.modules?.avatarState?.avatarMesh;
        for (const parent of [camera, avatar]) {
            parent?.traverse?.((child) => {
                if (child?.userData?.isPortalGun || child?.name === 'portal-gun') roots.push(child);
            });
        }
        for (const root of roots) {
            if (!root) continue;
            root.visible = false;
            root.traverse?.((child) => { child.visible = false; });
            root.parent?.remove(root);
        }
        this.gunView = null;
        this.gunHand = null;
    },

    placeGunVisuals() {
        const camera = this.modules?.viewerState?.camera;
        const avatar = this.modules?.avatarState?.avatarMesh;
        if (!camera || !this.gunView) return;
        const firstPerson = !avatar || camera.position.distanceTo(avatar.getWorldPosition(new THREE.Vector3())) < 1.15;
        if (this.gunView.parent !== camera) camera.add(this.gunView);
        this.gunView.position.set(0.28, -0.22, -0.55);
        this.gunView.rotation.set(0.08, 0.12, 0);
        this.gunView.scale.setScalar(1.35);
        this.gunView.visible = firstPerson || Boolean(this.modules?.viewerState?.renderer?.xr?.isPresenting);
        this.gunView.traverse((child) => { child.visible = this.gunView.visible; });
        if (avatar && this.gunHand) {
            if (this.gunHand.parent !== avatar) avatar.add(this.gunHand);
            this.gunHand.position.set(0.32, 0.95, 0.22);
            this.gunHand.rotation.set(-0.4, 0.2, 0.1);
            this.gunHand.scale.setScalar(1.6);
            this.gunHand.visible = !this.gunView.visible;
            this.gunHand.traverse((child) => { child.visible = this.gunHand.visible; });
        }
    },

    raycastGunShot() {
        const camera = this.modules?.viewerState?.camera;
        const scene = this.modules?.viewerState?.scene;
        if (!camera || !scene) return { hit: null, forward: [0, 0, -1], origin: [0, 1.6, 0] };
        const forward = new THREE.Vector3();
        camera.getWorldDirection(forward);
        const origin = camera.getWorldPosition(new THREE.Vector3());
        const raycaster = new THREE.Raycaster(origin, forward.clone(), 0, 2);
        const targets = [];
        scene.traverse((obj) => {
            if (!obj.isMesh || obj.userData?.isPortalWindow || obj.userData?.portalBeam || obj.userData?.isPortalGun) return;
            if (obj.userData?.isAvatar || obj.parent?.userData?.isAvatar) return;
            let parent = obj.parent;
            while (parent) {
                if (parent.userData?.isPortal || parent.userData?.isPortalGun) return;
                parent = parent.parent;
            }
            targets.push(obj);
        });
        const hits = raycaster.intersectObjects(targets, false);
        const hit = hits.find((item) => item.face && item.distance <= 2) || null;
        return {
            hit: hit ? {
                distance: hit.distance,
                point: [hit.point.x, hit.point.y, hit.point.z],
                normal: hit.face.normal.clone().transformDirection(hit.object.matrixWorld).toArray(),
            } : null,
            forward: [forward.x, forward.y, forward.z],
            origin: [origin.x, origin.y, origin.z],
        };
    },

    groundHeightAt(x, z, fallbackY) {
        const scene = this.modules?.viewerState?.scene;
        if (!scene) return fallbackY;
        const raycaster = new THREE.Raycaster(
            new THREE.Vector3(x, fallbackY + 3, z),
            new THREE.Vector3(0, -1, 0),
            0,
            8,
        );
        const hits = raycaster.intersectObjects(scene.children, true).filter((item) => (
            item.object?.isMesh
            && !item.object.userData?.isPortalWindow
            && !item.object.userData?.isPortalGun
            && !item.object.userData?.isAvatar
        ));
        return hits[0] ? hits[0].point.y : fallbackY;
    },

    showGunBeam(target) {
        const scene = this.modules?.viewerState?.scene;
        const camera = this.modules?.viewerState?.camera;
        if (!scene || !camera) return;
        import('./portalGunVisual.js').then(({ createPortalBeam, disposePortalGunMesh }) => {
            const from = camera.position.clone();
            const beam = createPortalBeam(from, target);
            scene.add(beam);
            window.setTimeout(() => {
                scene.remove(beam);
                disposePortalGunMesh(beam);
            }, 160);
        }).catch(() => {});
    },

    async closeNearbyMobilePortal() {
        const modules = await this.ensureModules();
        const manager = this.ensure();
        const pose = readPlayerPoseSync(modules.viewerState, modules.avatarState);
        let nearest = null;
        let nearestDist = 6;
        for (const portal of manager.portals.values()) {
            if (!portal.definition.mobile) continue;
            const dist = manager.playerDistance(portal, pose.position);
            if (dist < nearestDist) {
                nearest = portal;
                nearestDist = dist;
            }
        }
        if (!nearest) return null;
        const id = nearest.id;
        manager.removePortal(id, { persist: false });
        const { online } = await import('../network/peermesh.js');
        online?.send?.('mobile-portal', { action: 'despawn', portalId: id });
        return id;
    },

    async firePortalGun() {
        const modules = await this.ensureModules();
        const { canDeployMobilePortal, mobileExpiresAt, DEFAULT_MOBILE_MS } = await import('./directory.js');
        const { computeMobilePortalPlacement } = await import('./gunPlacement.js');
        const { user } = await import('../runtime/userState.js');
        const guest = user.getUserPrincipal?.() === '2vxsx-fae';
        if (!canDeployMobilePortal({ canInteract: modules.nodeSettings.canInteract && !guest })) {
            this.showGunHint('Guests cannot deploy a mobile portal.');
            return null;
        }
        if (modules.viewerState?.sceneEditorActive) return null;
        if (!this.gun().equipped) await this.togglePortalGun();
        if (!this.gun().destination?.id) {
            await this.chooseGunDestination();
            if (!this.gun().destination?.id) return null;
        }
        const manager = this.ensure();
        if (modules.viewerState?.scene) {
            manager.attach({
                renderer: modules.viewerState.renderer,
                scene: modules.viewerState.scene,
                getCamera: () => modules.viewerState.camera,
            });
        }
        await this.closeNearbyMobilePortal();
        const pose = readPlayerPoseSync(modules.viewerState, modules.avatarState);
        const camera = modules.viewerState.camera;
        const cameraPosition = camera
            ? camera.getWorldPosition(new THREE.Vector3()).toArray()
            : [pose.position.x, pose.position.y + 1, pose.position.z];
        const aim = this.raycastGunShot();
        const floorY = Number.isFinite(pose.position.y) ? pose.position.y : (cameraPosition[1] - 1);
        const provisional = computeMobilePortalPlacement({
            hit: aim.hit,
            cameraPosition,
            forward: aim.forward,
            groundY: floorY,
            height: 2.2,
        });
        const groundY = provisional.mode === 'air'
            ? this.groundHeightAt(provisional.position[0], provisional.position[2], floorY)
            : floorY;
        const placed = computeMobilePortalPlacement({
            hit: aim.hit,
            cameraPosition,
            forward: aim.forward,
            groundY,
            height: 2.2,
        });
        const beamTarget = new THREE.Vector3(...placed.position);
        this.showGunBeam(beamTarget);
        const entry = this.gun().destination;
        const portal = manager.addPortal({
            mode: 'door',
            mobile: true,
            destinationMode: 'dialable',
            position: placed.position,
            rotation: placed.rotation,
            width: 1.2,
            height: 2.2,
            windowWidth: 1.2,
            windowHeight: 2.2,
            targetNodeId: entry.id,
            destinationLabel: entry.name || entry.id,
            expiresAt: mobileExpiresAt(Date.now(), DEFAULT_MOBILE_MS),
            durationMs: DEFAULT_MOBILE_MS,
            confirmEntry: true,
        }, { persist: false });
        portal.group.visible = true;
        portal.group.scale.setScalar(1);
        if (manager.scene && portal.group.parent !== manager.scene) manager.scene.add(portal.group);
        portal.syncVisuals();
        const { online } = await import('../network/peermesh.js');
        online?.send?.('mobile-portal', { action: 'spawn', portal: serializePortal(portal) });
        return portal;
    },

    async deployMobilePortal() {
        if (!this.gun().equipped) await this.togglePortalGun();
        if (!this.gun().equipped) return null;
        return this.firePortalGun();
    },

    applyRemoteMobile(message = {}) {
        const manager = this.ensure();
        if (message.action === 'despawn' && message.portalId) {
            manager.removePortal(message.portalId, { persist: false });
            return;
        }
        if (message.action === 'spawn' && message.portal) {
            manager.addPortal({ ...message.portal, mobile: true }, { persist: false });
        }
    },
};
