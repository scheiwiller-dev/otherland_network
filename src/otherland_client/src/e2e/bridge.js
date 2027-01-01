/**
 * Localhost-only Playwright bridge.
 * Specs read world state and call typed canister methods without scraping WebGL.
 */

import { isLocalDevHost } from '../network/localDevOverrides.js';

function searchParams(search = typeof location !== 'undefined' ? location.search : '') {
    try {
        return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    } catch {
        return new URLSearchParams();
    }
}

/**
 * Return whether install e2e bridge.
 * @param {object} options Fields: hostname, search.
 * @returns {boolean}
 */
export function shouldInstallE2eBridge({
    hostname,
    search,
} = {}) {
    if (!isLocalDevHost(hostname ?? (typeof location !== 'undefined' ? location.hostname : ''))) {
        return false;
    }
    const params = searchParams(search ?? (typeof location !== 'undefined' ? location.search : ''));
    return params.get('e2e') === '1' || Boolean(params.get('e2eUser'));
}

function vec3(value) {
    if (!value) return null;
    return {
        x: Number(value.x) || 0,
        y: Number(value.y) || 0,
        z: Number(value.z) || 0,
    };
}

async function createApi() {
    const { user } = await import('../runtime/userState.js');
    const { nodeSettings } = await import('../runtime/nodeState.js');
    const { khetController } = await import('../khet/controller.js');
    const { worldController } = await import('../runtime/worldLoader.js');
    const { viewerState, sceneObjects } = await import('../runtime/sceneContext.js');
    const { avatarState } = await import('../avatars/avatar.js');
    const { portalRuntime } = await import('../runtime/portals.js');
    const { interactionRuntime } = await import('../runtime/interactions.js');
    const { worldLightRuntime } = await import('../runtime/worldLights.js');
    const { worldStateRuntime } = await import('../interactions/worldStateRuntime.js');
    const { getAdministratorActor, getUserNodeActor } = await import('../nodes/nodeManager.js');
    const { Actor, HttpAgent } = await import('@icp-sdk/core/agent');
    const { idlFactory } = await import('../bindings/user_node/user_node.did.js');
    const { getIdentity } = await import('../runtime/userState.js');
    const { httpAgentOptions } = await import('../network/network.js');

    async function actorFor(canisterId) {
        if (!canisterId || canisterId === nodeSettings.nodeId) {
            const current = await getUserNodeActor();
            if (current) return current;
        }
        const identity = getIdentity();
        const agent = await HttpAgent.create(httpAgentOptions(identity));
        return Actor.createActor(idlFactory, { agent, canisterId });
    }

    return {
        ready: true,
        principal() {
            return user.getUserPrincipal();
        },
        username() {
            return user.getUserName();
        },
        node() {
            return {
                nodeId: nodeSettings.nodeId,
                nodeType: nodeSettings.nodeType,
                worldConnected: Boolean(nodeSettings.worldConnected),
                owned: [...(nodeSettings.userOwnedNodes || [])],
            };
        },
        khets() {
            return Object.values(khetController.khets || {}).map((khet) => ({
                khetId: khet.khetId,
                label: khet.label || khet.name || '',
                position: khet.position,
                starterId: khet.starterId || '',
            }));
        },
        loadedKhets() {
            const rows = [];
            for (const [khetId, loaded] of worldController.loadedKhets?.entries?.() || []) {
                rows.push({
                    khetId,
                    level: loaded?.level || '',
                    isProxy: Boolean(loaded?.mesh?.userData?.isProxy),
                    visible: loaded?.mesh ? loaded.mesh.visible !== false : false,
                    isAvatar: Boolean(loaded?.isAvatar),
                });
            }
            return rows;
        },
        playerPosition() {
            const mesh = avatarState.avatarMesh;
            if (mesh?.getWorldPosition) {
                mesh.updateMatrixWorld?.(true);
                const scratch = mesh.position.clone();
                mesh.getWorldPosition(scratch);
                return vec3(scratch);
            }
            const rig = viewerState.playerRig?.position;
            if (rig) return vec3(rig);
            return vec3(mesh?.position);
        },
        teleport(x, y, z) {
            const next = { x: Number(x) || 0, y: Number(y) || 0, z: Number(z) || 0 };
            if (avatarState.avatarBody?.setTranslation) {
                avatarState.avatarBody.setTranslation(next, true);
            }
            if (viewerState.playerRig) {
                viewerState.playerRig.position.set(next.x, next.y, next.z);
                viewerState.playerRig.updateMatrixWorld?.(true);
            }
            return this.playerPosition();
        },
        async refreshHints() {
            const { updateActionHints } = await import('../ui/actionHints.js');
            await updateActionHints();
            return document.getElementById('interactionHint')?.textContent || '';
        },
        hintText() {
            return document.getElementById('interactionHint')?.textContent || '';
        },
        hintVisible() {
            const hint = document.getElementById('interactionHint');
            if (!hint) return false;
            return hint.classList.contains('is-visible') || hint.style.display === 'block';
        },
        portals() {
            return (portalRuntime.manager?.definitions?.() || []).map((portal) => ({
                id: portal.id,
                label: portal.destinationLabel || portal.label || '',
                targetNodeId: portal.targetNodeId || '',
            }));
        },
        interactions() {
            return (interactionRuntime.definitions?.() || []).map((point) => ({
                id: point.id,
                khetId: point.khetId,
                label: point.label,
                persistState: Boolean(point.persistState),
                event: point.action?.event || point.action?.behaviorType || '',
                targetKhetId: point.action?.targetKhetId || '',
            }));
        },
        interactionWorldPosition(pointId) {
            const point = interactionRuntime.points?.get?.(pointId)
                || (interactionRuntime.definitions?.() || []).find((entry) => entry.id === pointId);
            if (!point) return null;
            return interactionRuntime.worldPosition(point);
        },
        async triggerInteraction(pointId) {
            return interactionRuntime.trigger(pointId, { source: 'e2e' });
        },
        khetVisible(khetId) {
            const mesh = sceneObjects.find((obj) => obj?.userData?.khetId === khetId);
            if (!mesh) return null;
            return mesh.visible !== false;
        },
        lights() {
            const manager = worldLightRuntime.manager;
            const list = manager?.lights || manager?.definitions?.() || [];
            return (Array.isArray(list) ? list : []).map((light) => ({
                lightId: light.lightId || light.id,
                visible: light.visible !== false && light.on !== false,
                intensity: light.intensity,
            }));
        },
        worldState() {
            return worldStateRuntime.snapshot?.() || [];
        },
        async joinSession(canisterId) {
            const actor = await actorFor(canisterId);
            return actor.joinSession();
        },
        async leaveSession(canisterId) {
            const actor = await actorFor(canisterId);
            return actor.leaveSession();
        },
        async livePlayerCount(canisterId) {
            const actor = await actorFor(canisterId);
            return Number(await actor.getLivePlayerCount());
        },
        async getPortals(canisterId) {
            const actor = await actorFor(canisterId);
            return actor.getPortals();
        },
        async listNodes(offset = 0, limit = 20) {
            const actor = await getAdministratorActor();
            return actor.listNodes(offset, limit);
        },
        async flagWorldEditing() {
            const { flagWorldEditing } = await import('../world/worldRuntime.js');
            return flagWorldEditing();
        },
        async bringWorldOnline() {
            const { flagWorldLive } = await import('../world/worldRuntime.js');
            return flagWorldLive?.() || null;
        },
    };
}

/** Install `window.__otherlandE2e` after the menu has started, local replica only. */
export function installE2eBridge() {
    if (typeof window === 'undefined' || !shouldInstallE2eBridge()) return;
    const pending = createApi();
    window.__otherlandE2e = {
        ready: pending.then((api) => {
            window.__otherlandE2e = api;
            return api;
        }),
    };
}
