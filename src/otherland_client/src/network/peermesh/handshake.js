/**
 * TreeHouse host/guest handshake and PeerJS connection lifecycle.
 * Hosts greet with world metadata; guests request init after the data channel opens.
 */
import { nodeSettings } from '../../runtime/nodeState.js';
import { avatarState } from '../../avatars/avatar.js';
import { viewerState } from '../../runtime/sceneContext.js';
import { createLogger } from '../../utils/logger.js';
import { meshContext } from './context.js';

const log = createLogger('peermesh');

export const handshakeMethods = {
    hostJoinBlockReason: async function () {
        if (nodeSettings.nodeType !== 0) {
            return 'This TreeHouse is not hosting right now.';
        }
        if (!nodeSettings.peerNetworkAllowed) {
            return 'This TreeHouse is closed.';
        }
        try {
            const { loadTreehouseLifecycle } = await import('../../storage/treehouseStore.js');
            const { liveJoinAllowed, liveJoinBlockMessage } = await import('../../world/worldLifecycle.js');
            const lifecycle = loadTreehouseLifecycle();
            if (!liveJoinAllowed(lifecycle)) {
                return liveJoinBlockMessage(lifecycle) || 'This world is not open for live visitors.';
            }
        } catch (error) {
            log.warn('Could not read TreeHouse lifecycle for join check', error);
        }
        return '';
    },

    greetGuest: async function (conn) {
        const peerId = conn.peer;
        const blocked = await this.hostJoinBlockReason();
        if (blocked) {
            try { conn.send({ type: 'join-rejected', value: { reason: blocked } }); } catch { /* ignore */ }
            try { conn.close(); } catch { /* ignore */ }
            this.removeConnection(peerId, conn);
            return;
        }
        const otherPeers = [...this.connectedPeers.keys()].filter(id => id !== peerId);
        conn.send({ type: "peerList", value: otherPeers });
        const nodeConfig = await nodeSettings.exportNodeConfig();
        conn.send({ type: "init", value: nodeConfig });

        const avatarData = {};
        for (const [id, remote] of this.remoteAvatars.entries()) {
            avatarData[id] = remote.avatarId;
        }
        if (avatarState.selectedAvatarId && avatarState.selectedAvatarId !== 'viewer') {
            avatarData[this.ownID] = avatarState.selectedAvatarId;
        }
        conn.send({ type: "avatars", value: avatarData });
        conn.send({ type: "screenlist", value: this.hostScreenList() });
        conn.send({ type: 'atmosphere', value: viewerState.environment || null });
        conn.send({ type: 'lightlist', value: (await import('../../runtime/worldLights.js')).worldLightRuntime.definitions() });
        conn.send({
            type: 'outlinerfolders',
            value: (await import('../../editor/outlinerPersist.js')).currentOutlinerFolders(),
        });
        conn.send({
            type: 'khetscenemeta',
            value: (await import('../../editor/outlinerPersist.js')).currentKhetSceneMeta(),
        });
        const portals = await import('../../runtime/portals.js');
        conn.send({ type: 'portallist', value: portals.portalRuntime.manager?.definitions?.().filter((item) => !item.mobile) || [] });
        const behaviors = await import('../../runtime/behaviors.js');
        conn.send({ type: 'behaviorlist', value: behaviors.behaviorRuntime.definitions() });
        conn.send({ type: 'behaviorstate', value: behaviors.behaviorRuntime.snapshotStates() });
        const interactions = await import('../../runtime/interactions.js');
        conn.send({ type: 'interactionlist', value: interactions.interactionRuntime.definitions() });
        const emitRuntime = await import('../../interactions/emitRuntime.js');
        conn.send({ type: 'interactionstate', value: emitRuntime.snapshotInteractionStates() });
        const worldState = await import('../../interactions/worldStateRuntime.js');
        conn.send({ type: 'worldstate', value: worldState.snapshotPersistentWorldState() });
        import('../../world/worldRuntime.js').then(({ currentLifecycle }) => {
            conn.send({ type: 'world-lifecycle', value: currentLifecycle() });
        }).catch(() => {});
    },

    greetHost: async function (conn) {
        if (avatarState.selectedAvatarId) {
            conn.send({ type: "avatar", value: avatarState.selectedAvatarId });
        }
        if (String(avatarState.selectedAvatarId || '').startsWith('custom:')) {
            const customKhet = (await import('../../khet/controller.js')).khetController.getKhet(avatarState.selectedAvatarId);
            if (customKhet?.gltfData) {
                conn.send({
                    type: 'custom-avatar-data',
                    value: {
                        avatarId: avatarState.selectedAvatarId,
                        name: customKhet.name || 'Custom avatar',
                        bytes: customKhet.gltfData,
                    },
                });
            }
        }
        conn.send({ type: 'request-init', value: '' });
    },

    addConnection: function (conn) {
        const peerId = conn.peer;
        this.connectedPeers.set(peerId, conn);
        this.connected = true;
        if (meshContext.boundConnections.has(conn)) {
            if (conn.open) this.onConnectionOpen(conn);
            return;
        }
        meshContext.boundConnections.add(conn);
        const onOpen = () => this.onConnectionOpen(conn);
        conn.on('open', onOpen);
        conn.on('data', (data) => this.incomingData(peerId, data));
        conn.on('close', () => {
            if (this.pendingHostId === peerId) this.pendingHostId = "";
            this.removeConnection(peerId, conn);
        });
        if (conn.open) onOpen();
    },

    onConnectionOpen: async function (conn) {
        if (meshContext.greetedConnections.has(conn)) return;
        meshContext.greetedConnections.add(conn);
        const peerId = conn.peer;
        if (this.pendingHostId === peerId) this.pendingHostId = "";
        log.debug(`Connected to ${peerId}`);
        if (!meshContext.announcedPeers.has(peerId)) {
            meshContext.announcedPeers.add(peerId);
            meshContext.peerPresenceHandler('joined', peerId);
        }
        if (this.isHosting) {
            await this.greetGuest(conn);
        } else {
            await this.greetHost(conn);
        }
    },

    removeConnection: function (peerId, conn = null) {
        if (conn && this.connectedPeers.get(peerId) !== conn) return;
        this.connectedPeers.delete(peerId);
        const remote = this.remoteAvatars.get(peerId);
        if (remote && remote.mesh) viewerState.scene.remove(remote.mesh);
        this.remoteAvatars.delete(peerId);
        this.remoteAvatarQueue.delete(peerId);
        this.dropPeerPresence?.(peerId);
        log.debug(`Disconnected from ${peerId}`);
        if (meshContext.announcedPeers.has(peerId)) {
            meshContext.announcedPeers.delete(peerId);
            meshContext.peerPresenceHandler('left', peerId);
        }
        if (this.connectedPeers.size === 0) {
            this.connected = false;
            this.applyNodePeerRole();
        }
        import('../../world/worldRuntime.js').then(({ tickLifecycle }) => tickLifecycle()).catch(() => {});
    },

    connectToHost: function (hostId) {
        if (!hostId || !this.peer || this.connectedPeers.has(hostId) || this.pendingHostId === hostId) return;
        this.pendingHostId = hostId;
        this.joinRejectedReason = '';
        const conn = this.peer.connect(hostId);
        // Bind data/close immediately. Waiting until `open` can drop the host init.
        this.addConnection(conn);
        const enterBtn = typeof document !== 'undefined' ? document.getElementById('enter-treehouse-btn') : null;
        if (enterBtn) enterBtn.disabled = true;
    },

    waitForRemoteWorld: async function (options = {}) {
        const { waitForRemoteTreehouseWorld } = await import('../../treehouse/treehouseJoin.js');
        return waitForRemoteTreehouseWorld(this, options);
    },
};
