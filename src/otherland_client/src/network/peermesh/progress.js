/**
 * Peer world-download progress for the permanent top bar.
 * Legacy #download-container markup is gone; this is the only download reporter.
 */
import { clearTopBarProgress, showTopBarProgress } from '../../ui/topBarStatus.js';

export const PEER_DOWNLOAD_PROGRESS_ID = 'peer-download';

export function updatePeerDownloadProgress(percentage) {
    if (percentage >= 100) {
        clearTopBarProgress(PEER_DOWNLOAD_PROGRESS_ID);
        return;
    }
    showTopBarProgress({
        id: PEER_DOWNLOAD_PROGRESS_ID,
        label: 'Downloading world…',
        percent: percentage,
    });
}

export function startPeerDownloadProgress() {
    showTopBarProgress({
        id: PEER_DOWNLOAD_PROGRESS_ID,
        label: 'Downloading world…',
        percent: 0,
    });
}

export function clearPeerDownloadProgress() {
    clearTopBarProgress(PEER_DOWNLOAD_PROGRESS_ID);
}
