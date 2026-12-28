/**
 * Chunked GLB transfer, missing-chunk recovery, and hash-mismatch retry.
 * Guests request one khet at a time; hosts resend only the missing indexes.
 */
import { nodeSettings } from '../../runtime/nodeState.js';
import { saveToCache } from '../../storage/idbCache.js';
import { createLogger } from '../../utils/logger.js';
import { showTopBarError } from '../../ui/topBarStatus.js';
import { assembleChunks, computeSHA256, missingChunkIndexes } from './chunks.js';
import { clearPeerDownloadProgress, updatePeerDownloadProgress } from './progress.js';

const log = createLogger('peermesh');

export const transferMethods = {
    requestGltfData(khetId) {
        const promise = new Promise((resolve, reject) => {
            this.gltfDataResolvers.set(khetId, { resolve, reject }); // Store resolvers
            if (this.isJoined && this.connectedPeers.size > 0) {
                const hostConn = this.connectedPeers.values().next().value;
                if (hostConn) {
                    this.requestedKhets.add(khetId);
                    this.pendingGltfData.set(khetId, { 
                        chunks: new Map(), 
                        totalChunks: 0, 
                        totalSize: 0, 
                        receivedChunks: 0, 
                        hash: null 
                    });
                    hostConn.send({ type: "request-gltfdata", value: khetId });
                    log.debug(`Sent request-gltfdata for ${khetId} to host ${hostConn.peer}`);
                    this.currentKhetId = khetId;
                    setTimeout(() => {
                        const resolvers = this.gltfDataResolvers.get(khetId);
                        if (!resolvers) return;
                        resolvers.reject(new Error(`Timed out waiting for ${khetId}`));
                        this.gltfDataResolvers.delete(khetId);
                        if (this.currentKhetId === khetId) this.currentKhetId = null;
                        this.processNextKhet();
                    }, 30000);
                } else {
                    log.error("No host connection available");
                    reject("No host connection");
                    this.gltfDataResolvers.delete(khetId);
                    this.currentKhetId = null;
                    this.processNextKhet();
                }
            } else {
                log.error("Not joined or no peers connected");
                reject("Not joined or no peers connected");
                this.gltfDataResolvers.delete(khetId);
                this.currentKhetId = null;
                this.processNextKhet();
            }
        });
        this.gltfDataPromises.set(khetId, promise);
        return promise;
    },

    processNextKhet: function () {
        if (this.khetQueue.length > 0 && !this.currentKhetId) {
            const nextKhetId = this.khetQueue.shift();
            log.debug(`Processing next khet: ${nextKhetId}`);
            this.requestGltfData(nextKhetId);
        } else if (this.khetQueue.length === 0) {
            log.debug("Khet queue is empty");
        }
    },
    finalizeGltfData: async function(khetId) {
        const pending = this.pendingGltfData.get(khetId);
        if (!pending || pending.receivedChunks !== pending.totalChunks) {
            log.error(`Cannot finalize ${khetId}: incomplete data`);
            const resolvers = this.gltfDataResolvers.get(khetId);
            if (resolvers) {
                resolvers.reject(new Error(`Incomplete data for ${khetId}`));
                this.gltfDataResolvers.delete(khetId);
            }
            return;
        }
        const gltfData = assembleChunks(pending);
        try {
            const hash = await computeSHA256(gltfData);
            if (hash === pending.hash) {
                log.debug(`GLTF data for ${khetId} finalized successfully, size: ${pending.totalSize} bytes, hash: ${hash}`);
                this.khets[khetId].gltfData = gltfData;
                await saveToCache(khetId, this.khets[khetId]); // Assuming saveToCache is async
                this.pendingGltfData.delete(khetId);
                this.khetGltfDataLoaded.set(khetId, true);
                const resolvers = this.gltfDataResolvers.get(khetId);
                if (resolvers) {
                    resolvers.resolve(this.khets[khetId]);
                    this.gltfDataResolvers.delete(khetId);
                }
                this.checkAllKhetsLoaded();
            } else {
                log.error(`Hash mismatch for ${khetId}: expected ${pending.hash}, got ${hash}`);
                const retried = this.retryGltfAfterHashMismatch(khetId);
                if (!retried) {
                    const resolvers = this.gltfDataResolvers.get(khetId);
                    if (resolvers) {
                        resolvers.reject(new Error(`Hash mismatch for ${khetId}`));
                        this.gltfDataResolvers.delete(khetId);
                    }
                    showTopBarError('Downloaded world data failed the integrity check.');
                }
            }
        } catch (error) {
            log.error(`Error finalizing ${khetId}:`, error);
            const resolvers = this.gltfDataResolvers.get(khetId);
            if (resolvers) {
                resolvers.reject(error);
                this.gltfDataResolvers.delete(khetId);
            }
        }
    },

    requestMissingChunks(khetId, missingChunks) {
        const conn = this.connectedPeers.values().next().value;
        if (conn) {
            conn.send({ 
                type: "request-missing-chunks", 
                value: { khetId, missingChunks } 
            });
        }
    },

    /** Ask the host again for chunks that never arrived. Bounded so a bad transfer cannot loop. */
    recoverMissingChunks(khetId) {
        const pending = this.pendingGltfData.get(khetId);
        if (!pending || !pending.totalChunks) return false;
        pending.missingRetries = (pending.missingRetries || 0) + 1;
        if (pending.missingRetries > 3) {
            showTopBarError('TreeHouse download stalled. Try connecting again.');
            return false;
        }
        const missing = missingChunkIndexes(pending);
        if (!missing.length) return false;
        this.requestMissingChunks(khetId, missing);
        return true;
    },

    retryGltfAfterHashMismatch(khetId) {
        const pending = this.pendingGltfData.get(khetId) || {};
        const retries = (pending.hashRetries || 0) + 1;
        if (retries > 2) return false;
        this.pendingGltfData.delete(khetId);
        const hostConn = this.connectedPeers.values().next().value;
        if (!hostConn) return false;
        this.pendingGltfData.set(khetId, {
            chunks: new Map(),
            totalChunks: 0,
            totalSize: 0,
            receivedChunks: 0,
            hash: null,
            hashRetries: retries,
        });
        hostConn.send({ type: 'request-gltfdata', value: khetId });
        this.currentKhetId = khetId;
        return true;
    },

    checkAllKhetsLoaded: function () {
        const allLoaded = [...this.khetGltfDataLoaded.values()].every(loaded => loaded);
        if (allLoaded && this.khetsAreLoaded) {
            log.debug("All khets including gltfData are loaded");
            updatePeerDownloadProgress(100);
            clearPeerDownloadProgress();
            const enterBtn = typeof document !== 'undefined' ? document.getElementById('enter-treehouse-btn') : null;
            if (enterBtn) enterBtn.disabled = false;
        }
    },
};
