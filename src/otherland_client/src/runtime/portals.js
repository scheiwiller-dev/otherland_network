/**
 * Unified Portal Plane System public facade.
 * Door and barrier modes share PortalPlane: render-target preview, range gating,
 * oblique clipping, and seamless pose teleport. Callers keep importing this module.
 */
import {
    DEFAULT_CLOSE_RANGE,
    DEFAULT_OPEN_RANGE,
    DEFAULT_PORTAL_HEIGHT,
    DEFAULT_PORTAL_WIDTH,
    PORTAL_OPEN_SPEED,
    PORTAL_RT_SIZE,
    normalizePortalDefinition,
    serializePortal,
} from '../portals/definition.js';
import { PortalManager } from '../portals/manager.js';
import {
    applyPendingArrival,
    applyPlayerTeleportSync,
    handlePortalCross,
    maybeInteractPortal,
    readPlayerPoseSync,
} from '../portals/crossing.js';
import { mobileGunRuntime } from '../portals/mobileGunRuntime.js';

export {
    DEFAULT_CLOSE_RANGE,
    DEFAULT_OPEN_RANGE,
    DEFAULT_PORTAL_HEIGHT,
    DEFAULT_PORTAL_WIDTH,
    PORTAL_OPEN_SPEED,
    PORTAL_RT_SIZE,
    normalizePortalDefinition,
    serializePortal,
    PortalManager,
};

async function runtimeModules() {
    const [{ viewerState }, { avatarState }, { lookState }, { nodeSettings }] = await Promise.all([
        import('./sceneContext.js'),
        import('../avatars/avatar.js'),
        import('./cameraController.js'),
        import('./nodeState.js'),
    ]);
    return { viewerState, avatarState, lookState, nodeSettings };
}

export const portalRuntime = {
    manager: null,
    modules: null,
    crossingBusy: false,
    pendingArrival: null,

    async ensureModules() {
        if (!this.modules) this.modules = await runtimeModules();
        return this.modules;
    },

    ensure() {
        if (!this.manager) {
            this.manager = new PortalManager({
                persist: true,
                onTeleport: (transformed) => {
                    if (this.modules) applyPlayerTeleportSync(transformed, this.modules);
                },
            });
        }
        const viewerState = this.modules?.viewerState;
        // Live saves always go through commitPortals so TreeHouse, user nodes, and peers stay aligned.
        this.manager.persistHandler = () => {
            this.commitPortals();
        };
        // Door travel writes pendingArrival on this runtime so the destination world can spawn at the exit portal.
        this.manager.doorRuntime = this;
        if (viewerState) {
            this.manager.attach({
                renderer: viewerState.renderer,
                scene: viewerState.scene,
                getCamera: () => {
                    if (viewerState.renderer?.xr?.isPresenting) {
                        return viewerState.renderer.xr.getCamera(viewerState.camera);
                    }
                    return viewerState.camera;
                },
            });
        }
        return this.manager;
    },
    async syncWorld() {
        const modules = await this.ensureModules();
        const manager = this.ensure();
        const { loadPortalsForNode } = await import('../portals/persist.js');
        const { online } = await import('../network/peermesh.js');
        const list = await loadPortalsForNode({
            nodeType: modules.nodeSettings.nodeType,
            peerPortals: online.portals || [],
            getActor: async () => {
                const { getUserNodeActor } = await import('../nodes/nodeManager.js');
                return getUserNodeActor();
            },
        });
        manager.load(list);
        this.bindLiveInput();
        await this.applyPendingArrival();
        return manager;
    },


    async applyPendingArrival() {
        return applyPendingArrival(this);
    },

    async commitPortals() {
        const modules = await this.ensureModules();
        const manager = this.ensure();
        const { persistPortalsForNode } = await import('../portals/persist.js');
        await persistPortalsForNode(manager.definitions(), {
            nodeType: modules.nodeSettings.nodeType,
            canBuild: modules.nodeSettings.canBuild,
            getActor: async () => {
                const { getUserNodeActor } = await import('../nodes/nodeManager.js');
                return getUserNodeActor();
            },
        });
        const { online } = await import('../network/peermesh.js');
        online?.send?.('portallist', manager.definitions().filter((item) => !item.mobile));
    },

    async retargetPortal(portalId, entry) {
        const modules = await this.ensureModules();
        const { canRedialPortal } = await import('../portals/directory.js');
        const manager = this.ensure();
        const portal = manager.getPortal(portalId);
        if (!portal || !entry?.id) return false;
        if (!canRedialPortal({
            destinationMode: portal.definition.destinationMode,
            canInteract: modules.nodeSettings.canInteract,
        })) {
            const hint = document.getElementById('interactionHint');
            if (hint) {
                hint.textContent = 'Guests can look through portals, but cannot re-dial them.';
                hint.classList.add('is-visible');
            }
            return false;
        }
        portal.setDefinition({
            targetNodeId: entry.id,
            destinationLabel: entry.name || entry.id,
            linkedPortalId: null,
        });
        await this.commitPortals();
        const { online } = await import('../network/peermesh.js');
        online?.send?.('portal-retarget', {
            portalId,
            targetNodeId: entry.id,
            destinationLabel: entry.name || entry.id,
        });
        return true;
    },

    async openDialer(portalId) {
        const { openPortalDialer } = await import('../portals/dialer.js');
        const entry = await openPortalDialer({ title: 'Portal Dialer' });
        if (!entry) return false;
        return this.retargetPortal(portalId, entry);
    },

    applyRemotePortals(list = []) {
        const manager = this.ensure();
        const mobile = manager.definitions().filter((item) => item.mobile);
        manager.load([...(Array.isArray(list) ? list : []), ...mobile]);
    },

    applyRemoteRetarget(message = {}) {
        const portal = this.ensure().getPortal(message.portalId);
        if (!portal) return;
        portal.setDefinition({
            targetNodeId: message.targetNodeId,
            destinationLabel: message.destinationLabel || message.targetNodeId,
            linkedPortalId: null,
        });
    },

    updateFromViewer(delta) {
        if (!this.modules?.viewerState?.scene || !this.modules?.viewerState?.camera) {
            this.ensureModules().then(() => this.ensure());
            return [];
        }
        const manager = this.ensure();
        manager.followHostMeshes((khetId) => {
            const scene = this.modules.viewerState.scene;
            let found = null;
            scene?.traverse?.((obj) => {
                if (!found && obj?.userData?.khetId === khetId) found = obj;
            });
            return found;
        });
        if (this.gun().equipped) this.syncGunVisuals();
        const pose = readPlayerPoseSync(this.modules.viewerState, this.modules.avatarState);
        const events = manager.update(pose.position, delta);
        for (const event of events) {
            if (event.type === 'expired') {
                import('../network/peermesh.js').then(({ online }) => {
                    online?.send?.('mobile-portal', { action: 'despawn', portalId: event.portal.id });
                }).catch(() => {});
            }
        }
        if (!this.crossingBusy) {
            for (const event of events) {
                if (event.type === 'cross') this.handleCross(event.portal, pose);
            }
            this.maybeInteract(pose);
        }
        return events;
    },

    maybeInteract(pose) {
        maybeInteractPortal(this, pose);
    },

    async handleCross(portal, pose) {
        return handlePortalCross(this, portal, pose);
    },

    renderBeforeMainPass() {
        if (!this.manager) return 0;
        const xrPresenting = Boolean(this.modules?.viewerState?.renderer?.xr?.isPresenting);
        if (xrPresenting) return 0;
        return this.manager.renderActivePortals();
    },

    async addDemoPortals() {
        const modules = await this.ensureModules();
        const manager = this.ensure();
        const camera = modules.viewerState.camera;
        const origin = camera
            ? [camera.position.x, 1.2, camera.position.z + 4]
            : [0, 1.2, 4];
        const doors = manager.addLinkedPair({
            mode: 'door',
            origin,
            destination: [origin[0] + 10, 1.2, origin[2] - 8],
            destinationLabel: 'TreeHouse door',
        });
        const barriers = manager.addLinkedPair({
            mode: 'barrier',
            origin: [origin[0] - 4, 1.2, origin[2]],
            destination: [origin[0] - 4, 1.2, origin[2] - 12],
            destinationLabel: 'Inner realm',
        });
        const nodeDoor = manager.addPortal({
            mode: 'door',
            position: [origin[0] + 4, 1.2, origin[2]],
            destinationLabel: 'Demo Node',
            targetNodeId: modules.nodeSettings.userOwnedNodes?.[0]?.canisterId || 'demo-node',
        });
        await this.commitPortals();
        return { doors, barriers, nodeDoor };
    },
};

Object.assign(portalRuntime, mobileGunRuntime);
