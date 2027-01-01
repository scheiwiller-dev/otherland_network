/** Wait for a remote TreeHouse handshake and asset download before entering. */

export const REMOTE_WORLD_TIMEOUT_MS = 20_000;

/**
 * Remote world ready.
 * @param {Function} online
 * @returns {boolean}
 */
export function remoteWorldReady(online) {
    if (!online?.nodeConfig || !online.khetsAreLoaded) return false;
    const loaded = online.khetGltfDataLoaded;
    if (!loaded || typeof loaded.values !== 'function') return true;
    return [...loaded.values()].every(Boolean);
}

/**
 * Remote join failure message.
 * @param {Function} online
 * @returns {string}
 */
export function remoteJoinFailureMessage(online) {
    if (online?.joinRejectedReason) return String(online.joinRejectedReason);
    if (!online?.connectedPeers?.size) {
        return 'Could not reach that TreeHouse. Ask the host to open Otherland and keep their TreeHouse open.';
    }
    if (!online.nodeConfig) {
        return 'Connected to the host, but the TreeHouse handshake did not finish.';
    }
    return 'The TreeHouse world did not finish downloading.';
}

/**
 * Wait for remote treehouse world.
 * @param {Function} online
 * @param {object} options Fields: timeoutMs, now, sleep.
 * @returns {Promise<void>}
 */
export async function waitForRemoteTreehouseWorld(online, {
    timeoutMs = REMOTE_WORLD_TIMEOUT_MS,
    now = () => Date.now(),
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
    const start = now();
    try {
        const { showTopBarProgress } = await import('../ui/topBarStatus.js');
        showTopBarProgress({ id: 'peer-download', label: 'Downloading world…' });
    } catch { /* top bar may not be ready in tests */ }
    while (now() - start < timeoutMs) {
        if (online?.joinRejectedReason) {
            const message = remoteJoinFailureMessage(online);
            try {
                const { clearTopBarProgress, showTopBarError } = await import('../ui/topBarStatus.js');
                clearTopBarProgress('peer-download');
                showTopBarError(message);
            } catch { /* ignore */ }
            return { ok: false, message };
        }
        if (remoteWorldReady(online)) {
            try {
                const { clearTopBarProgress } = await import('../ui/topBarStatus.js');
                clearTopBarProgress('peer-download');
            } catch { /* ignore */ }
            return { ok: true };
        }
        await sleep(50);
    }
    const message = remoteJoinFailureMessage(online);
    try {
        const { clearTopBarProgress, showTopBarError } = await import('../ui/topBarStatus.js');
        clearTopBarProgress('peer-download');
        showTopBarError(message);
    } catch { /* ignore */ }
    return { ok: false, message };
}
