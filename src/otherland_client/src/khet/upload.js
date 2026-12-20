import { Principal } from '@icp-sdk/core/principal';
import { nodeSettings } from '../runtime/nodeState.js';
import { getUserNodeActor } from '../nodeManager.js';
import { saveToCache } from '../storage/idbCache.js';
import { updateKhetTable } from './uiTable.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('khet/upload');

// **Upload Khet to Canisters**
// Upload the Khet to the storage and backend canisters
export async function uploadKhet(khet) {

    // Wait for authentication to complete
    const backendActor = await getUserNodeActor();

    const CHUNK_SIZE = 2000000; // Little below 2MB chunk size for uploading large files
    const gltfData = khet.gltfData;
    const totalChunks = Math.ceil(gltfData.byteLength / CHUNK_SIZE); // Calculate number of chunks

    // const blobId = crypto.randomUUID(); // Generate a unique blob ID
    // khet.gltfDataRef = [Principal.fromText(storageCanisterId), blobId, khet.gltfDataSize];

    // Save Khet to cache immediately
    await saveToCache(khet.khetId, khet);
    log.debug(`Khet ${khet.khetId} cached for immediate use`);

    // Create a metadata-only khet object (exclude the large gltfData)
    const khetMetadata = {
        khetId: khet.khetId,
        khetType: khet.khetType,
        gltfDataSize: khet.gltfData.byteLength,
        gltfDataRef: [], // Will be set by initKhetUpload
        position: khet.position,
        originalSize: khet.originalSize,
        scale: khet.scale,
        textures: khet.textures,
        animations: khet.animations,
        code: khet.code,
        supportedInteractions: khet.supportedInteractions,
        interactionPoints: khet.interactionPoints,
        hash: khet.hash
    };
    const result = await backendActor.initKhetUpload(khetMetadata);

    // Initialize Khet upload in backend with hash check
    let blobId;
    if (result.existing) {
        blobId = result.existing;
        khet.gltfDataRef = [[Principal.fromText(nodeSettings.nodeId), blobId, khet.gltfDataSize]];
        log.debug(`Khet ${khet.khetId} reusing existing blobId ${blobId}`); // No upload needed; asset already exists
        

        // Hide the progress bar
        document.getElementById("upload-bar").innerHTML = "Asset Already Uploaded";
        setTimeout(() => {
            document.getElementById('upload-container').style.display = 'none';
        }, 2000);

        return khet;

    } else if (result.new) {
        blobId = result.new;
        khet.gltfDataRef = [[Principal.fromText(nodeSettings.nodeId), blobId, khet.gltfDataSize]];
        log.debug(`Khet ${khet.khetId} initialized with new blobId ${blobId}`);
    } else {
        throw new Error('Unexpected response from initKhetUpload');
    }

    // Perform upload in the background
    (async () => {
        try {
            const totalChunks = Math.ceil(gltfData.byteLength / CHUNK_SIZE);
            for (let i = 0; i < totalChunks; i++) {
                const start = i * CHUNK_SIZE;
                const end = Math.min(start + CHUNK_SIZE, gltfData.byteLength);
                const chunk = gltfData.subarray(start, end);
                const chunkBlob = new Blob([chunk]);
                log.debug(`Uploading chunk ${i + 1} of ${totalChunks} for blobId: ${blobId}, size: ${chunk.length} bytes`);
                await backendActor.storeBlobChunk(blobId, i, new Uint8Array(await chunkBlob.arrayBuffer()));
            }

            // Finalize the Khet upload
            const finalizeResult = await backendActor.finalizeKhetUpload(khet.khetId, blobId, totalChunks);
            if (finalizeResult && finalizeResult.length > 0) {
                throw new Error(`Finalize failed: ${finalizeResult[0]}`);
            }

            // Hide the progress bar
            document.getElementById("upload-bar").innerHTML = "Asset Upload Complete";
            setTimeout(() => {
                document.getElementById('upload-container').style.display = 'none';
            }, 2000);

            log.debug(`Khet ${khet.khetId} upload finalized successfully`);
            await updateKhetTable();
        } catch (error) {
            log.error('Background upload failed:', error);
            await backendActor.deleteBlob(blobId); // Clean up on failure
            await backendActor.abortKhetUpload(khet.khetId); // Clean up pending khet

            // Hide the progress bar
            document.getElementById("upload-bar").innerHTML = "Error Uploading Asset";
            setTimeout(() => {
                document.getElementById('upload-container').style.display = 'none';
            }, 2000);
        }
    })();

    return khet; // Return immediately with the cached reference
}
