/**
 * Inbound PeerJS message dispatch for TreeHouse sync, assets, chat, and co-build.
 * Binary payloads are GLB chunks that follow a preceding gltfdata-chunk header.
 */
import { nodeSettings } from '../../runtime/nodeState.js';
import { getFromCache } from '../../storage/idbCache.js';
import { sceneObjects, viewerState } from '../../runtime/sceneContext.js';
import { khetController } from '../../khet/controller.js';
import { userIsInWorld } from '../../ui/menuEvents.js';
import { restoreTexturesFromCache, restoreTexturesFromPeer } from '../../materials/materialConfig.js';
import { applyKhetMaterials } from '../../materials/applyMaterial.js';
import { createLogger } from '../../utils/logger.js';
import { showTopBarError } from '../../ui/topBarStatus.js';
import { asUint8Array, prepareForSending, restoreAfterReceiving } from './codec.js';
import { CHUNK_SIZE, computeSHA256, splitIntoChunks } from './chunks.js';
import { isPeerMuted, meshContext } from './context.js';
import { startPeerDownloadProgress, updatePeerDownloadProgress } from './progress.js';
import { connectPeer } from './peerConnect.js';

const log = createLogger('peermesh');

/** TreeHouse join rejection notices apply only to guests visiting a hosted TreeHouse. */
export function shouldShowTreehouseJoinRejected({ nodeType, isJoined } = {}) {
    return Boolean(isJoined) && Number(nodeType) === 1;
}

export const messageMethods = {
    incomingData: async function (peerId, data) {
        log.debug(`Received from ${peerId}:`, data instanceof Uint8Array ? `Uint8Array(${data.length})` : data);
        if (typeof data === 'object' && data.type) {
            switch (data.type) {
                case "join-rejected":
                    // Network-node visitors also set isJoined; only TreeHouse guests should see this notice.
                    if (shouldShowTreehouseJoinRejected({
                        nodeType: nodeSettings.nodeType,
                        isJoined: this.isJoined,
                    })) {
                        this.joinRejectedReason = String(data.value?.reason || 'This TreeHouse is not open for visitors.');
                        showTopBarError(this.joinRejectedReason);
                        import('../../ui/dialogs.js').then(({ showNoticeDialog }) => {
                            showNoticeDialog({
                                title: 'TreeHouse unavailable',
                                message: this.joinRejectedReason,
                            });
                        }).catch(() => {});
                    }
                    break;

                case "request-init":
                    if (this.isHosting) {
                        const conn = this.connectedPeers.get(peerId);
                        if (conn) await this.greetGuest(conn);
                    }
                    break;

                case "init":
                    if (this.isJoined) {
                        log.debug("Node Configuration received, asking for khetlist");
                        this.joinRejectedReason = '';
                        this.khetLoadingProgress = 0;
                        this.khetLoadingGoal = data.value.totalSize;
                        this.nodeConfig = data.value;
                        nodeSettings.importNodeConfig(data.value);
                        if (nodeSettings.nodeType === 1 && this.remoteID) {
                            import('../../treehouse/visitedTreehouses.js').then(({ rememberVisitedTreehouse }) => {
                                rememberVisitedTreehouse({
                                    peerId: this.remoteID,
                                    label: data.value.ownerUsername
                                        ? `${data.value.ownerUsername}'s TreeHouse`
                                        : (nodeSettings.remoteTreehouseLabel || undefined),
                                    ownerPrincipal: data.value.ownerPrincipal || '',
                                    ownerUsername: data.value.ownerUsername || '',
                                });
                            }).catch(() => {});
                        }
                        startPeerDownloadProgress();
                        this.send("request-khetlist", "", peerId);
                        this.send("request-screenlist", "", peerId);
                    }
                    break;

                case "request-screenlist":
                    if (this.isHosting) {
                        this.send("screenlist", this.hostScreenList(), peerId);
                    }
                    break;

                case "atmosphere":
                    if (this.isJoined && data.value) {
                        this.atmosphere = data.value;
                        import('../../runtime/environment.js').then(({ applyEnvironmentSettings }) => {
                            applyEnvironmentSettings(data.value);
                        }).catch(() => {});
                    }
                    break;

                case "portallist":
                    if (this.isJoined) {
                        this.portals = Array.isArray(data.value) ? data.value : [];
                        import('../../runtime/portals.js').then(({ portalRuntime }) => {
                            portalRuntime.applyRemotePortals(this.portals);
                        }).catch(() => {});
                    }
                    break;

                case "portal-retarget":
                    if (this.isJoined && data.value) {
                        import('../../runtime/portals.js').then(({ portalRuntime }) => {
                            portalRuntime.applyRemoteRetarget(data.value);
                        }).catch(() => {});
                    }
                    break;

                case "avatar-look":
                    if (data.value) {
                        import('../../avatars/customizer.js').then(({ applyRemoteLook }) => {
                            applyRemoteLook(peerId, data.value);
                        }).catch(() => {});
                    }
                    break;

                case "edit-presence":
                    if (data.value) {
                        import('../../editor/cobuildRuntime.js').then(({ noteBuilder }) => noteBuilder(data.value)).catch(() => {});
                    }
                    break;

                case "edit-lock":
                    import('../../editor/cobuildRuntime.js').then(({ remoteLock }) => remoteLock(data.value)).catch(() => {});
                    break;

                case "edit-unlock":
                    import('../../editor/cobuildRuntime.js').then(({ remoteUnlock }) => remoteUnlock(data.value)).catch(() => {});
                    break;

                case "edit-delta":
                    import('../../editor/cobuildRuntime.js').then(({ applyRemoteDelta }) => applyRemoteDelta(data.value)).catch(() => {});
                    break;

                case "mobile-portal":
                    if (this.isJoined && data.value) {
                        import('../../runtime/portals.js').then(({ portalRuntime }) => {
                            portalRuntime.applyRemoteMobile(data.value);
                        }).catch(() => {});
                    }
                    break;

                case "behaviorlist":
                    if (this.isJoined) {
                        this.behaviors = Array.isArray(data.value) ? data.value : [];
                        import('../../runtime/behaviors.js').then(({ behaviorRuntime }) => {
                            behaviorRuntime.replaceAll(this.behaviors);
                        }).catch(() => {});
                    }
                    break;

                case "interactionlist":
                    if (this.isJoined) {
                        this.interactions = Array.isArray(data.value) ? data.value : [];
                        import('../../runtime/interactions.js').then(({ interactionRuntime }) => {
                            interactionRuntime.replaceAll(this.interactions);
                        }).catch(() => {});
                    }
                    break;

                case "behaviorstate":
                    if (this.isJoined) {
                        import('../../runtime/behaviors.js').then(({ behaviorRuntime }) => {
                            behaviorRuntime.applyStates(data.value);
                        }).catch(() => {});
                    }
                    break;

                case "interactionemit":
                    if ((this.isJoined || this.isHosting) && data.value) {
                        import('../../interactions/emitRuntime.js').then(({ applyRemoteInteractionEmit }) => {
                            applyRemoteInteractionEmit(data.value);
                        }).catch(() => {});
                        if (this.isHosting) {
                            for (const [otherId, conn] of this.connectedPeers.entries()) {
                                if (otherId !== peerId) conn.send({ type: 'interactionemit', value: data.value });
                            }
                        }
                    }
                    break;

                case "interactionstate":
                    if (this.isJoined) {
                        this.interactionStates = Array.isArray(data.value) ? data.value : [];
                        import('../../interactions/emitRuntime.js').then(({ applyRemoteInteractionStates }) => {
                            applyRemoteInteractionStates(this.interactionStates);
                        }).catch(() => {});
                    }
                    break;

                case "worldstate":
                    if (this.isJoined) {
                        this.worldState = Array.isArray(data.value) ? data.value : [];
                        import('../../interactions/worldStateRuntime.js').then(({ worldStateRuntime }) => {
                            worldStateRuntime.replaceAll(this.worldState);
                            worldStateRuntime.applyToScene(this.worldState);
                        }).catch(() => {});
                    }
                    break;

                case "lightlist":
                    if (this.isJoined) {
                        this.lights = Array.isArray(data.value) ? data.value : [];
                        import('../../runtime/worldLights.js').then(({ worldLightRuntime }) => {
                            worldLightRuntime.ensure().replaceAll(this.lights);
                        }).catch(() => {});
                    }
                    break;

                case "outlinerfolders":
                    if (this.isJoined) {
                        this.outlinerFolders = Array.isArray(data.value) ? data.value : [];
                        import('../../editor/outlinerPersist.js').then(({ setCachedOutlinerFolders }) => {
                            setCachedOutlinerFolders(this.outlinerFolders);
                        }).catch(() => {});
                    }
                    break;

                case "khetscenemeta":
                    if (this.isJoined) {
                        this.khetSceneMeta = Array.isArray(data.value) ? data.value : [];
                        import('../../editor/outlinerPersist.js').then(({ applyLoadedSceneState, currentOutlinerFolders }) => {
                            applyLoadedSceneState(this.khets, {
                                folders: currentOutlinerFolders(),
                                sceneMeta: this.khetSceneMeta,
                            });
                        }).catch(() => {});
                    }
                    break;

                case "screenlist":
                    if (this.isJoined) {
                        this.screens = Array.isArray(data.value) ? data.value : [];
                        if (typeof this.onScreenList === 'function') {
                            this.onScreenList(this.screens);
                        }
                    }
                    break;

                case "request-khetlist":
                    if (this.isHosting) {
                        log.debug("Khetlist Request received, sending khets");
                        const preparedKhets = {};
                        for (const [khetId, khet] of Object.entries(nodeSettings.localKhets)) {
                            const { gltfData, ...metadata } = khet;
                            const cachedKhet = await getFromCache(khetId);
                            metadata.textures = restoreTexturesFromCache(metadata.textures, cachedKhet?.textures);
                            preparedKhets[khetId] = prepareForSending(metadata);
                        }
                        this.send("khetlist", preparedKhets, peerId);
                    }
                    break;

                case "khet-material":
                    if (this.isJoined && data.value?.khetId) {
                        const khetId = data.value.khetId;
                        const textures = restoreTexturesFromPeer(data.value.textures);
                        if (this.khets[khetId]) this.khets[khetId].textures = textures;
                        const live = khetController.getKhet(khetId);
                        if (live) live.textures = textures;
                        const mesh = sceneObjects.find((obj) => obj?.userData?.khetId === khetId);
                        if (mesh && live) {
                            applyKhetMaterials(mesh, live).catch((error) => {
                                log.error(`Failed to apply live material for ${khetId}:`, error);
                            });
                        }
                    }
                    break;

                case "khetlist":
                    if (this.isJoined) {
                        log.debug("Khetlist received");
                        const khetsReceived = data.value;
                        for (const [khetId, khet] of Object.entries(khetsReceived)) {
                            const restoredKhet = restoreAfterReceiving(khet);
                            this.khets[khetId] = restoredKhet;
                            if (!restoredKhet.gltfData) {
                                this.khetGltfDataLoaded.set(khetId, false);
                                this.khetQueue.push(khetId);
                            } else {
                                this.khetGltfDataLoaded.set(khetId, true);
                            }
                        }
                        this.khetsAreLoaded = true;
                        this.processNextKhet();
                        this.checkAllKhetsLoaded();
                    }
                    break;

                case "request-gltfdata":
                    if (this.isHosting) {
                        const khetId = data.value;
                        const khet = nodeSettings.getLocalKhet(khetId);

                        // Get 3D data from cache
                        const cachedKhet = await getFromCache(khetId);
                        if (khet && cachedKhet && cachedKhet.gltfData) {
                            khet.gltfData = cachedKhet.gltfData;
                        } else if (!khet?.gltfData) {
                            log.warn(`Khet ${khetId} in localKhets missing gltfData in cache`);
                        }

                        const gltfBytes = asUint8Array(khet?.gltfData);
                        if (!gltfBytes) {
                            this.send('gltfdata-missing', khetId, peerId);
                            break;
                        }
                        // Send 3D data in chunks if available
                        if (khet && gltfBytes) {
                            const conn = this.connectedPeers.get(peerId);
                            if (conn) {
                                const chunks = splitIntoChunks(gltfBytes, CHUNK_SIZE);
                                const totalChunks = chunks.length;
                                const hash = await computeSHA256(gltfBytes);
                                conn.send({
                                    type: "gltfdata-meta",
                                    value: { khetId, totalChunks, totalSize: gltfBytes.byteLength, hash }
                                });
                                log.debug(`Sent gltfdata-meta for ${khetId}: ${totalChunks} chunks, size: ${khet.gltfData.byteLength}, hash: ${hash}`);
                                for (let index = 0; index < totalChunks; index++) {
                                    conn.send({ 
                                        type: "gltfdata-chunk", 
                                        value: { khetId, index, totalChunks } 
                                    });
                                    conn.send(chunks[index]);
                                    log.debug(`Sent chunk ${index + 1}/${totalChunks} for ${khetId}, size: ${chunks[index].length} bytes`);
                                    await new Promise(resolve => setTimeout(resolve, 10));
                                }
                                conn.send({ type: "gltfdata-chunk-end", value: { khetId } });
                                log.debug(`Sent gltfdata-chunk-end for ${khetId}`);
                            }
                        }
                    }
                    break;

                case "gltfdata-missing":
                    if (this.isJoined) {
                        const khetId = data.value;
                        const resolvers = this.gltfDataResolvers.get(khetId);
                        if (resolvers) {
                            resolvers.reject(new Error(`Host is missing 3D data for ${khetId}`));
                            this.gltfDataResolvers.delete(khetId);
                        }
                        this.khetGltfDataLoaded.set(khetId, true);
                        if (this.currentKhetId === khetId) this.currentKhetId = null;
                        this.processNextKhet();
                        this.checkAllKhetsLoaded();
                    }
                    break;

                case "gltfdata-meta":
                    if (this.isJoined && data.value.khetId === this.currentKhetId) {
                        const { khetId, totalChunks, totalSize, hash } = data.value;
                        this.pendingGltfData.set(khetId, {
                            chunks: new Map(),
                            receivedChunks: 0,
                            totalChunks,
                            totalSize,
                            hash
                        });
                        this.khetLoadingGoal = totalSize;
                        this.khetLoadingProgress = 0;
                        log.debug(`Received gltfdata-meta for ${khetId}: ${totalChunks} chunks, size: ${totalSize}, hash: ${hash}`);
                    }
                    break;

                case "gltfdata-chunk":
                    if (this.isJoined && data.value.khetId === this.currentKhetId) {
                        const { khetId, index, totalChunks } = data.value;
                        this.expectedChunk = { khetId, index, totalChunks };
                        log.debug(`Expecting chunk ${index + 1}/${totalChunks} for ${khetId}`);
                    }
                    break;

                case "gltfdata-chunk-end":
                    if (this.isJoined && data.value.khetId === this.currentKhetId) {
                        const khetId = data.value.khetId;
                        const pending = this.pendingGltfData.get(khetId);
                        if (pending && pending.receivedChunks === pending.totalChunks) {
                            log.debug(`Received gltfdata-chunk-end for ${khetId}, all chunks confirmed`);
                            this.finalizeGltfData(khetId);
                        } else {
                            log.debug(`Received gltfdata-chunk-end for ${khetId}, but chunks incomplete: ${pending?.receivedChunks}/${pending?.totalChunks}`);
                            this.recoverMissingChunks(khetId);
                        }
                    }
                    break;

                case "peerList":
                    if (this.isJoined) {
                        const peerList = data.value;
                        for (const otherPeerId of peerList) {
                            if (!this.connectedPeers.has(otherPeerId)) {
                                const conn = connectPeer(this.peer, otherPeerId);
                                if (!conn) continue;
                                conn.on('open', () => this.addConnection(conn));
                            }
                        }
                    }
                    break;

                case "request-missing-chunks":
                    if (this.isHosting) {
                        const { khetId, missingChunks } = data.value;
                        const khet = nodeSettings.getLocalKhet(khetId);
                        const gltfBytes = asUint8Array(khet?.gltfData);
                        if (khet && gltfBytes) {
                            const conn = this.connectedPeers.get(peerId);
                            if (conn) {
                                const chunks = splitIntoChunks(gltfBytes, CHUNK_SIZE);
                                for (const index of missingChunks) {
                                    if (index >= 0 && index < chunks.length) {
                                        conn.send({ 
                                            type: "gltfdata-chunk", 
                                            value: { khetId, index, totalChunks: chunks.length } 
                                        });
                                        conn.send(chunks[index]);
                                        log.debug(`Resent chunk ${index + 1}/${chunks.length} for ${khetId}, size: ${chunks[index].length} bytes`);
                                    }
                                }
                            }
                        }
                    }
                    break;

                case "avatars":
                    if (this.isJoined) {
                        const avatars = data.value;
                        for (const [peerId, avatarId] of Object.entries(avatars)) {
                            this.remoteAvatarQueue.set(peerId, avatarId);
                            log.debug(`Received avatar ID ${avatarId} for peer ${peerId}, queued for loading`);
                            if (this.khets[avatarId] && this.khets[avatarId].gltfData) {
                                log.debug(`Avatar khet ${avatarId} already available`);
                            } else {
                                log.debug(`Requesting gltfData for avatar khet ${avatarId}`);
                                this.khetQueue.push(avatarId);
                                if (!this.currentKhetId) this.processNextKhet();
                            }
                        }
                    }
                    break;

                case "avatar":
                    const avatarId = data.value;
                    if (!avatarId || avatarId === 'viewer') {
                        const remote = this.remoteAvatars.get(peerId);
                        if (remote?.mesh) viewerState.scene.remove(remote.mesh);
                        this.remoteAvatars.delete(peerId);
                        this.remoteAvatarQueue.delete(peerId);
                        break;
                    }
                    this.remoteAvatarQueue.set(peerId, avatarId);
                    log.debug(`Received avatar ID ${avatarId} from ${peerId}`);

                    if (userIsInWorld) {
                        if (khetController.khets[avatarId] && khetController.khets[avatarId].gltfData) {
                            await this.loadRemoteAvatars(); // Load immediately from local data
                        } else if (String(avatarId).startsWith('custom:')) {
                            this.send('request-custom-avatar', avatarId, peerId);
                        } else {
                            log.error(`Khet ${avatarId} not found locally for peer ${peerId}`);
                        }
                    } else {
                        this.remoteAvatarQueue.set(peerId, avatarId);
                        log.debug(`Received avatar ID ${avatarId} from ${peerId}, queued for loading`);
                    }
                    break;

                case "custom-avatar-data":
                    if (data.value?.avatarId && data.value?.bytes) {
                        const { registerRemoteCustomAvatar } = await import('../../avatars/customLoad.js');
                        const raw = data.value.bytes;
                        const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
                        registerRemoteCustomAvatar(
                            data.value.avatarId,
                            bytes,
                            data.value.name,
                        );
                        this.remoteAvatarQueue.set(peerId, data.value.avatarId);
                        if (userIsInWorld) await this.loadRemoteAvatars();
                    }
                    break;

                case "request-custom-avatar":
                    {
                        const requestedId = data.value;
                        const local = khetController.khets[requestedId];
                        if (local?.gltfData) {
                            this.send('custom-avatar-data', {
                                avatarId: requestedId,
                                name: local.name || 'Custom avatar',
                                bytes: local.gltfData,
                            }, peerId);
                        }
                    }
                    break;

                case "position":
                    if (userIsInWorld || this.connectedPeers.has(peerId) || this.networkMode) {
                        this.latestPositions.set(peerId, data.value);
                        const remoteAvatar = this.remoteAvatars.get(peerId);
                        if (remoteAvatar && remoteAvatar.mesh) {
                            const { position, quaternion } = data.value;
                            remoteAvatar.mesh.position.set(position.x, position.y, position.z);
                            remoteAvatar.mesh.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
                            //console.log(`Updated position for peer ${peerId}`);
                        } else {
                            //console.log(`Avatar mesh for peer ${peerId} not yet loaded, position stored`);
                        }
                    }
                    break;

                case "chat":
                    if (isPeerMuted(peerId, this.peerPrincipals)) break;
                    if (this.isHosting) {
                        for (const conn of this.connectedPeers.values()) {
                            if (conn.peer !== peerId) conn.send({ type: "chat", value: data.value });
                        }
                    }
                    meshContext.chatHandler(data.value);
                    break;

                case "dm":
                    meshContext.dmHandler({
                        ...(data.value || {}),
                        channel: 'dm',
                        fromPeerId: peerId,
                    });
                    break;

                case "world-lifecycle":
                    import('../../world/worldRuntime.js').then(({ handleLifecyclePeerMessage }) => {
                        handleLifecyclePeerMessage(data.value);
                    }).catch(() => {});
                    break;

                case "moderation":
                    if (data.value?.action === 'kick') {
                        import('../../ui/dialogs.js').then(({ showNoticeDialog }) => {
                            showNoticeDialog({
                                title: 'Removed from node',
                                message: 'A moderator removed you from this session.',
                            });
                        }).catch(() => {});
                    }
                    break;

                default:
                    log.debug(`Unknown data type from ${peerId}:`, data);
            }
        } else if (asUint8Array(data)) {
            const chunkBytes = asUint8Array(data);
            if (this.isJoined && this.expectedChunk && this.expectedChunk.khetId === this.currentKhetId) {
                const { khetId, index, totalChunks } = this.expectedChunk;
                const pending = this.pendingGltfData.get(khetId);
                if (!pending) {
                    log.error(`No pending data for ${khetId}`);
                    this.expectedChunk = null;
                    return;
                }
                if (!pending.chunks.has(index)) {
                    pending.chunks.set(index, chunkBytes);
                    pending.receivedChunks++;
                    log.debug(`Stored chunk ${index + 1}/${totalChunks} for ${khetId}, receivedChunks: ${pending.receivedChunks}`);
                    this.khetLoadingProgress += chunkBytes.length;
                    const percentage = (this.khetLoadingProgress / this.khetLoadingGoal) * 100;
                    updatePeerDownloadProgress(percentage);
                } else {
                    log.debug(`Chunk ${index + 1} for ${khetId} already received`);
                }
                this.expectedChunk = null;
                if (pending.receivedChunks === pending.totalChunks) {
                    log.debug(`All chunks received for ${khetId}, finalizing`);
                    this.finalizeGltfData(khetId);
                    this.currentKhetId = null;
                    this.processNextKhet();
                }
            } else {
                log.warn("Received Uint8Array but no expectedChunk or not joined", {
                    isJoined: this.isJoined,
                    expectedChunk: this.expectedChunk,
                    currentKhetId: this.currentKhetId
                });
            }
        }
    },
};
