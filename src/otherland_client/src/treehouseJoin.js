/** Wait for a remote TreeHouse handshake and asset download before entering. */

export const REMOTE_WORLD_TIMEOUT_MS = 20_000;

export function remoteWorldReady(online) {
    if (!online?.nodeConfig || !online.khetsAreLoaded) return false;
    const loaded = online.khetGltfDataLoaded;
    if (!loaded || typeof loaded.values !== 'function') return true;
    return [...loaded.values()].every(Boolean);
}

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

export async function waitForRemoteTreehouseWorld(online, {
    timeoutMs = REMOTE_WORLD_TIMEOUT_MS,
    now = () => Date.now(),
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
    const start = now();
    while (now() - start < timeoutMs) {
        if (online?.joinRejectedReason) {
            return { ok: false, message: remoteJoinFailureMessage(online) };
        }
        if (remoteWorldReady(online)) return { ok: true };
        await sleep(50);
    }
    return { ok: false, message: remoteJoinFailureMessage(online) };
}
