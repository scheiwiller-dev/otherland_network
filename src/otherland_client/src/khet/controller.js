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

    // Load khets for TreeHouse (local/PeerJS) or a user_node (queries + cached blobs).
    async loadAllKhets() {
        let allKhets = [];
        this.khets = {};
    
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
                    label: 'Downloading world…',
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
                        log.debug(`Loaded gltfData for Khet ${khet.khetId} from cache`);
                    } else {
                        const ref = blobRefParts(khet.gltfDataRef);
                        if (!ref) {
                            log.warn(`Khet ${khet.khetId} is missing a blob reference`);
                        } else {
                            try {
                                khet.gltfData = await downloadBlobChunks({
                                    actor: backendActor,
                                    blobId: ref.blobId,
                                    size: ref.size,
                                });
                                await saveToCache(khet.khetId, khet);
                            } catch (error) {
                                log.warn(`Failed to fetch gltfData for Khet ${khet.khetId}`, error);
                            }
                        }
                    }
                    loadedCount += 1;
                    showTopBarProgress({
                        id: 'world-download',
                        label: 'Downloading world…',
                        current: loadedCount,
                        total: backendKhets.length,
                    });
                    allKhets.push(khet);
                }
                clearTopBarProgress('world-download');
                log.debug(`Total Khets loaded from backend: ${allKhets.length}`);
                return allKhets;
            } catch (error) {
                log.error('Error loading all Khets from backend:', error);
                clearTopBarProgress('world-download');
                showTopBarError('Could not download this world.');
                return [];
            }
        }
    },

    // Fetch gltfData for a specific khet if not already loaded
    async fetchGltfDataForKhet(khetId) {
        if (this.gltfFetches.has(khetId)) {
            return this.gltfFetches.get(khetId);
        }
        const pending = this.loadGltfDataForKhet(khetId).finally(() => {
            this.gltfFetches.delete(khetId);
        });
        this.gltfFetches.set(khetId, pending);
        return pending;
    },

    async loadGltfDataForKhet(khetId) {
        const khet = this.khets[khetId];
        if (!khet) {
            log.error(`Khet ${khetId} not found`);
            return false;
        }
        if (khet.gltfData) {
            return true; // Already has data
        }

        // Try cache first
        const cachedKhet = await getFromCache(khetId);
        if (cachedKhet && cachedKhet.gltfData) {
            khet.gltfData = cachedKhet.gltfData;
            khet.textures = mergeCachedKhetAssets(khet, cachedKhet).textures;
            log.debug(`Loaded gltfData for Khet ${khetId} from cache`);
            return true;
        }

        if (nodeSettings.nodeType == 1) {
            try {
                const { online } = await import('../network/peermesh.js');
                const fullKhet = await online.requestGltfData(khetId);
                if (fullKhet?.gltfData) {
                    khet.gltfData = fullKhet.gltfData;
                    await saveToCache(khetId, khet);
                    return true;
                }
            } catch (error) {
                log.error(`Error fetching gltfData for Khet ${khetId} from peer:`, error);
            }
            return false;
        }

        // Fetch from node
        const ref = blobRefParts(khet.gltfDataRef);
        if (ref) {
            const backendActor = await getUserNodeActor();
            try {
                showTopBarProgress({ id: 'khet-download', label: 'Downloading asset…', percent: 0 });
                khet.gltfData = await downloadBlobChunks({
                    actor: backendActor,
                    blobId: ref.blobId,
                    size: ref.size,
                    onProgress: ({ current, total, percent }) => {
                        showTopBarProgress({
                            id: 'khet-download',
                            label: 'Downloading asset…',
                            current,
                            total,
                            percent,
                        });
                    },
                });
                await saveToCache(khetId, khet);
                clearTopBarProgress('khet-download');
                log.debug(`Fetched and cached gltfData for Khet ${khetId}`);
                return true;
            } catch (error) {
                log.warn(`Failed to fetch gltfData for Khet ${khetId}`, error);
                clearTopBarProgress('khet-download');
                showTopBarError('Could not download this asset.');
                return false;
            }
        }
        return false;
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
        return;
    }
};
