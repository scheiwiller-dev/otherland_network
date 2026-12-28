import { Principal } from '@icp-sdk/core/principal';
import { nodeSettings } from '../runtime/nodeState.js';
import { getUserNodeActor } from '../nodes/nodeManager.js';
import { saveToCache } from '../storage/idbCache.js';
import { updateKhetTable } from './uiTable.js';
import { khetMetadataForCanister } from './pose.js';
import { createLogger } from '../utils/logger.js';
import { withRetry } from '../utils/retry.js';
import { unwrapNodeResult } from '../utils/nodeResult.js';
import { KHET_CHUNK_SIZE, uploadBlobChunks } from './chunks.js';
import {
    clearTopBarProgress,
    showTopBarError,
    showTopBarNotice,
    showTopBarProgress,
} from '../ui/topBarStatus.js';

const log = createLogger('khet/upload');
const UPLOAD_PROGRESS_ID = 'khet-upload';

function setUploadBar(text, { hideAfterMs = 0 } = {}) {
    if (typeof document === 'undefined') return;
    const bar = document.getElementById('upload-bar');
    const container = document.getElementById('upload-container');
    if (bar) bar.innerHTML = text;
    if (hideAfterMs > 0 && container) {
        setTimeout(() => {
            container.style.display = 'none';
        }, hideAfterMs);
    } else if (container && text) {
        container.style.display = 'block';
    }
}

async function cleanupFailedUpload(backendActor, khet, blobId) {
    try {
        if (blobId) unwrapNodeResult(await backendActor.deleteBlob(blobId));
    } catch (error) {
        log.warn('Could not delete blob after a failed upload', error);
    }
    try {
        if (khet?.khetId) unwrapNodeResult(await backendActor.abortKhetUpload(khet.khetId));
    } catch (error) {
        log.warn('Could not abort khet upload after a failure', error);
    }
}

// Upload the Khet to the user_node canister in 2 MB chunks.
export async function uploadKhet(khet) {
    const backendActor = await getUserNodeActor();
    const gltfData = khet.gltfData;

    await saveToCache(khet.khetId, khet);
    log.debug(`Khet ${khet.khetId} cached for immediate use`);

    const khetMetadata = {
        ...khetMetadataForCanister({
            ...khet,
            gltfDataSize: khet.gltfData.byteLength,
            gltfDataRef: [],
        }),
        supportedInteractions: khet.supportedInteractions,
        interactionPoints: khet.interactionPoints,
    };

    showTopBarProgress({ id: UPLOAD_PROGRESS_ID, label: 'Uploading asset…', percent: 0 });
    setUploadBar('Uploading Asset Data');

    let result;
    try {
        result = unwrapNodeResult(await withRetry(() => backendActor.initKhetUpload(khetMetadata)));
    } catch (error) {
        clearTopBarProgress(UPLOAD_PROGRESS_ID);
        showTopBarError(error?.message ? `Asset upload failed: ${error.message}` : 'Could not start the asset upload.');
        throw error;
    }

    let blobId;
    if (result.existing) {
        blobId = result.existing;
        khet.gltfDataRef = [[Principal.fromText(nodeSettings.nodeId), blobId, khet.gltfDataSize]];
        log.debug(`Khet ${khet.khetId} reusing existing blobId ${blobId}`);
        clearTopBarProgress(UPLOAD_PROGRESS_ID);
        showTopBarNotice('Asset already uploaded.');
        setUploadBar('Asset Already Uploaded', { hideAfterMs: 2000 });
        return khet;
    }
    if (result.new) {
        blobId = result.new;
        khet.gltfDataRef = [[Principal.fromText(nodeSettings.nodeId), blobId, khet.gltfDataSize]];
        log.debug(`Khet ${khet.khetId} initialized with new blobId ${blobId}`);
    } else {
        clearTopBarProgress(UPLOAD_PROGRESS_ID);
        showTopBarError('Could not start the asset upload.');
        throw new Error('Unexpected response from initKhetUpload');
    }

    // Finish the chunk writes in the background so placement stays responsive.
    (async () => {
        try {
            await uploadBlobChunks({
                actor: backendActor,
                blobId,
                data: gltfData,
                onProgress: ({ current, total, percent }) => {
                    showTopBarProgress({
                        id: UPLOAD_PROGRESS_ID,
                        label: 'Uploading asset…',
                        current,
                        total,
                        percent,
                    });
                    setUploadBar(`Uploading Asset Data at ${Math.round(percent)}%`);
                },
            });

            const totalChunks = Math.ceil(gltfData.byteLength / KHET_CHUNK_SIZE);
            const finalizeResult = await withRetry(() => backendActor.finalizeKhetUpload(khet.khetId, blobId, totalChunks));
            if (finalizeResult && finalizeResult.length > 0) {
                throw new Error(`Finalize failed: ${finalizeResult[0]}`);
            }

            clearTopBarProgress(UPLOAD_PROGRESS_ID);
            showTopBarNotice('Asset upload complete.');
            setUploadBar('Asset Upload Complete', { hideAfterMs: 2000 });
            log.debug(`Khet ${khet.khetId} upload finalized successfully`);
            await updateKhetTable();
        } catch (error) {
            log.error('Background upload failed:', error);
            await cleanupFailedUpload(backendActor, khet, blobId);
            clearTopBarProgress(UPLOAD_PROGRESS_ID);
            showTopBarError(error?.message ? `Asset upload failed: ${error.message}` : 'Error uploading asset.');
            setUploadBar('Error Uploading Asset', { hideAfterMs: 2000 });
        }
    })().catch((error) => {
        log.error('Background upload cleanup failed:', error);
        clearTopBarProgress(UPLOAD_PROGRESS_ID);
        showTopBarError('Error uploading asset.');
    });

    return khet;
}
