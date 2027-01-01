import { nodeSettings } from '../runtime/nodeState.js';
import { getUserNodeActor } from '../nodes/nodeManager.js';
import { getFromCache, saveToCache } from '../storage/idbCache.js';
import { applyKhetPoseDefaults } from './pose.js';
import { mergeCachedKhetAssets } from '../materials/persistMaterial.js';
import { createLogger } from '../utils/logger.js';
import { withRetry } from '../utils/retry.js';
import { blobRefParts, downloadBlobChunks } from './chunks.js';
import {
    clearTopBarProgress,
    showTopBarError,
    showTopBarProgress,
} from '../ui/topBarStatus.js';

const log = createLogger('khet/controller');

// In-memory khet catalogue for the active world. gltfFetches coalesces duplicate downloads.
export const khetController = {
    khets: {}, // { khetId: khet }
    gltfFetches: new Map(),
    downloadAbort: null,

    abortDownloads() {
        this.downloadAbort?.abort?.();
        this.downloadAbort = null;
        this.gltfFetches.clear();
    },

    downloadSignal() {
        if (!this.downloadAbort || this.downloadAbort.signal?.aborted) {
            this.downloadAbort = typeof AbortController === 'function' ? new AbortController() : null;
        }
        return this.downloadAbort?.signal || null;
    },

    // Load khets for TreeHouse (local/PeerJS) or a user_node (queries + cached blobs).
    async loadAllKhets({ downloadBlobs = true } = {}) {
        let allKhets = [];
        this.khets = {};
        this.abortDownloads();
        this.downloadSignal();
    
        if (nodeSettings.nodeType == 0) { // Own TreeHouse: Load khets from local storage
            for (const [khetId, khetMetadata] of Object.entries(nodeSettings.localKhets)) {

                // Get 3D data from cache
                const cachedKhet = await getFromCache(khetId);
                if (cachedKhet && cachedKhet.gltfData) {
                    const khet = applyKhetPoseDefaults(mergeCachedKhetAssets(khetMetadata, cachedKhet));
                    this.khets[khetId] = khet;
                    allKhets.push(khet);
                } else {
                    log.warn(`Khet ${khetId} in localKhets missing gltfData in cache`);
                }
            }
            log.debug(`Loaded ${allKhets.length} Khets from TreeHouse`);
            return allKhets;
            
        } else if (nodeSettings.nodeType == 1) {// Friend's TreeHouse: Load from online.khets via PeerJS
            const { online } = await import('../network/peermesh.js');
            if (!online.khetsAreLoaded && typeof online.waitForRemoteWorld === 'function') {
                await online.waitForRemoteWorld();
            }
            if (online.khetsAreLoaded) {
                log.debug("Loading Khets from Peer Network");
                this.khets = { ...online.khets }; // Clone to avoid direct reference issues
                for (const khet of Object.values(this.khets)) {
                    applyKhetPoseDefaults(khet);
                }
                allKhets = Object.values(this.khets);
    
                // Ensure gltfData is present; fetch from cache or request from peer if missing
                for (const [khetId, khet] of Object.entries(this.khets)) {
                    if (!downloadBlobs) continue;
                    if (!khet.gltfData) {
                        const cachedKhet = await getFromCache(khetId);
                        if (cachedKhet && cachedKhet.gltfData) {
                            khet.gltfData = cachedKhet.gltfData;
                            log.debug(`Loaded gltfData for Khet ${khetId} from cache`);
                        } else {

                            // Request gltfData from the peer (host)
                            try {
                                const fullKhet = await online.requestGltfData(khetId);
                                if (fullKhet && fullKhet.gltfData) {
                                    khet.gltfData = fullKhet.gltfData;
                                    await saveToCache(khetId, khet);
                                    log.debug(`Fetched gltfData for Khet ${khetId} from peer`);
                                } else {
                                    log.warn(`Failed to fetch gltfData for Khet ${khetId} from peer`);
                                }
                            } catch (error) {
                                log.error(`Error fetching gltfData for Khet ${khetId}:`, error);
                            }
                        }
                    } else {
                        await saveToCache(khetId, khet); // Cache if gltfData is already present
                    }
                }
                return allKhets;
            } else {
                log.debug("Still loading Khets from Peer Network");
                return [];
            }
        } else { // Own Node (2) or Otherland Node (3): Load from user_node
            log.debug("Loading Khet List from Node Backend");
            const backendActor = await getUserNodeActor();
            try {
                const backendKhets = await withRetry(() => backendActor.getAllKhets());
                log.debug(`Backend returned ${backendKhets.length} Khets`);
                showTopBarProgress({
                    id: 'world-download',
                    label: downloadBlobs ? 'Downloading world…' : 'Loading world catalogue…',
                    current: 0,
                    total: backendKhets.length,
                });
                let loadedCount = 0;
                for (const khet of backendKhets) {
                    applyKhetPoseDefaults(khet);
                    this.khets[khet.khetId] = khet;

                    // Prefer the local hash cache so join does not re-query every blob.
                    const cachedKhet = await getFromCache(khet.khetId);
                    if (cachedKhet && cachedKhet.gltfData) {
                        khet.gltfData = cachedKhet.gltfData;
                        if (cachedKhet.textures) {
                            khet.textures = mergeCachedKhetAssets(khet, cachedKhet).textures;
                        }
                        if (!khet.label && cachedKhet.label) khet.label = cachedKhet.label;
                        if (!khet.folderId && cachedKhet.folderId) khet.folderId = cachedKhet.folderId;
                        if (!khet.name && cachedKhet.name) khet.name = cachedKhet.name;
                        if (!khet.starterId && cachedKhet.starterId) khet.starterId = cachedKhet.starterId;
                        if (cachedKhet.lodGltfData) khet.lodGltfData = cachedKhet.lodGltfData;
                        log.debug(`Loaded gltfData for Khet ${khet.khetId} from cache`);
                    } else if (downloadBlobs) {
                        const ref = blobRefParts(khet.gltfDataRef);
                        if (!ref) {
                            log.warn(`Khet ${khet.khetId} is missing a blob reference`);
                        } else {
                            try {
                                khet.gltfData = await downloadBlobChunks({
                                    actor: backendActor,
                                    blobId: ref.blobId,
                                    size: ref.size,
                                    signal: this.downloadSignal(),
                                });
                                await saveToCache(khet.khetId, khet);
                            } catch (error) {
                                if (error?.aborted || error?.name === 'AbortError') throw error;
                                log.warn(`Failed to fetch gltfData for Khet ${khet.khetId}`, error);
                            }
                        }
                    }
                    loadedCount += 1;
                    showTopBarProgress({
                        id: 'world-download',
                        label: downloadBlobs ? 'Downloading world…' : 'Loading world catalogue…',
                        current: loadedCount,
                        total: backendKhets.length,
                    });
                    allKhets.push(khet);
                }
                clearTopBarProgress('world-download');
                log.debug(`Total Khets loaded from backend: ${allKhets.length}`);
                return allKhets;
            } catch (error) {
                clearTopBarProgress('world-download');
                if (error?.aborted || error?.name === 'AbortError') {
                    log.debug('World download aborted');
                    return [];
                }
                log.error('Error loading all Khets from backend:', error);
                showTopBarError('Could not download this world.');
                return [];
            }
        }
    },

    // Fetch gltfData for a specific khet if not already loaded
    async fetchGltfDataForKhet(khetId, { lod = false } = {}) {
        const key = lod ? `${khetId}::lod` : khetId;
        if (this.gltfFetches.has(key)) {
            return this.gltfFetches.get(key);
        }
        const pending = this.loadGltfDataForKhet(khetId, { lod }).finally(() => {
            this.gltfFetches.delete(key);
        });
        this.gltfFetches.set(key, pending);
        return pending;
    },

    async loadGltfDataForKhet(khetId, { lod = false } = {}) {
        const khet = this.khets[khetId];
        if (!khet) {
            log.error(`Khet ${khetId} not found`);
            return false;
        }
        const dataKey = lod ? 'lodGltfData' : 'gltfData';
        if (khet[dataKey]) {
            return true; // Already has data
        }

        // Try cache first. LOD loads must use lodGltfData only — never a cached full GLB.
        const cachedKhet = await getFromCache(lod ? `${khetId}::lod` : khetId);
        if (cachedKhet && cachedKhet[dataKey]) {
            khet[dataKey] = cachedKhet[dataKey];
            if (!lod) khet.textures = mergeCachedKhetAssets(khet, cachedKhet).textures;
            log.debug(`Loaded ${dataKey} for Khet ${khetId} from cache`);
            return true;
        }
        if (lod) {
            const cachedFull = await getFromCache(khetId);
            if (cachedFull?.lodGltfData) {
                khet.lodGltfData = cachedFull.lodGltfData;
                log.debug(`Loaded lodGltfData for Khet ${khetId} from full-asset cache`);
                return true;
            }
        }
        if (!lod) {
            const cachedFull = await getFromCache(khetId);
            if (cachedFull?.lodGltfData) khet.lodGltfData = cachedFull.lodGltfData;
        }

        if (nodeSettings.nodeType == 1) {
            try {
                const { online } = await import('../network/peermesh.js');
                const fullKhet = await online.requestGltfData(khetId);
                if (fullKhet?.gltfData) {
                    khet.gltfData = fullKhet.gltfData;
                    if (fullKhet.lodGltfData) khet.lodGltfData = fullKhet.lodGltfData;
                    await saveToCache(khetId, khet);
                    return Boolean(khet[dataKey]);
                }
            } catch (error) {
                log.error(`Error fetching gltfData for Khet ${khetId} from peer:`, error);
            }
            return false;
        }

        // Fetch from node
        const ref = blobRefParts(lod ? khet.lodGltfDataRef : khet.gltfDataRef);
        if (ref) {
            const backendActor = await getUserNodeActor();
            try {
                if (!lod) showTopBarProgress({ id: 'khet-download', label: 'Downloading asset…', percent: 0 });
                khet[dataKey] = await downloadBlobChunks({
                    actor: backendActor,
                    blobId: ref.blobId,
                    size: ref.size,
                    signal: this.downloadSignal(),
                    onProgress: lod ? null : ({ current, total, percent }) => {
                        showTopBarProgress({
                            id: 'khet-download',
                            label: 'Downloading asset…',
                            current,
                            total,
                            percent,
                        });
                    },
                });
                await saveToCache(lod ? `${khetId}::lod` : khetId, lod ? { lodGltfData: khet.lodGltfData } : khet);
                if (!lod) clearTopBarProgress('khet-download');
                log.debug(`Fetched and cached ${dataKey} for Khet ${khetId}`);
                return true;
            } catch (error) {
                if (!lod) clearTopBarProgress('khet-download');
                if (error?.aborted || error?.name === 'AbortError') return false;
                log.warn(`Failed to fetch ${dataKey} for Khet ${khetId}`, error);
                if (!lod) showTopBarError('Could not download this asset.');
                return false;
            }
        }
        return false;
    },

    async fetchLodGltfDataForKhet(khetId) {
        return this.fetchGltfDataForKhet(khetId, { lod: true });
    },

    // Get a specific Khet by ID
    getKhet(khetId) {
        return this.khets[khetId] || null;
    },

    // Get all avatars
    getAvatars() {
        log.debug('All Khets before filtering:', khetController.khets);
        const avatars = Object.values(this.khets).filter(khet => khet.khetType === 'Avatar');
        log.debug('Filtered Avatars:', avatars);
        return avatars;
    },

    // Remove a Khet from the list, but keep the asset in cache
    async removeEntry(khetId) {
        if (nodeSettings.nodeType == 0) {

            // Remove from treehouse metadata and persist
            delete nodeSettings.localKhets[khetId];
            nodeSettings.saveLocalKhets();
            delete this.khets[khetId];
            import('../interactions/worldStateRuntime.js').then(({ dropPersistentWorldStateKhet }) => {
                dropPersistentWorldStateKhet(khetId);
            }).catch(() => {});
        } else if (nodeSettings.nodeType == 2) {

            // Existing logic for Own Node
            const backendActor = await getUserNodeActor();
            const { unwrapNodeResult } = await import('../utils/nodeResult.js');
            unwrapNodeResult(await backendActor.removeKhet(khetId));
            delete this.khets[khetId];
            import('../interactions/worldStateRuntime.js').then(({ dropPersistentWorldStateKhet }) => {
                dropPersistentWorldStateKhet(khetId);
            }).catch(() => {});
        } else {
            log.warn(`Cannot remove Khet for nodeType ${nodeSettings.nodeType}`);
        }
    },

    // Removes all khets
    clearKhet() {
        if (nodeSettings.nodeType == 0) {
            nodeSettings.localKhets = {};
            nodeSettings.saveLocalKhets();
        }
        this.khets = {};
        this.abortDownloads();
        return;
    }
};
