import { createLogger } from './utils/logger.js';
import { CANISTER_IDS } from './canisterIds.js';

const log = createLogger('networkStatus');

/** Calm copy for the Nodes tab when Cardinal cannot be reached. TreeHouse stays usable. */
export const CARDINAL_OFFLINE_STATUS =
    'Network features are offline. TreeHouse still works without Cardinal.';

let cardinalReachable = Boolean(CANISTER_IDS.CARDINAL);
const reachabilityListeners = new Set();

function emitReachability() {
    for (const listener of reachabilityListeners) {
        try { listener(cardinalReachable); } catch { /* ignore listener errors */ }
    }
}

export function isCardinalReachable() {
    return Boolean(cardinalReachable);
}

export function setCardinalReachable(reachable) {
    const next = Boolean(reachable);
    if (cardinalReachable === next) return cardinalReachable;
    cardinalReachable = next;
    emitReachability();
    return cardinalReachable;
}

export function onCardinalReachabilityChange(listener) {
    if (typeof listener === 'function') reachabilityListeners.add(listener);
    return () => reachabilityListeners.delete(listener);
}

export function setNetworkStatus(message) {
    const el = typeof document !== 'undefined' ? document.getElementById('network-status') : null;
    if (el) el.textContent = message || '';
}

export function clearNetworkStatus() {
    setNetworkStatus('');
    setCardinalReachable(true);
}

export function reportCardinalUnavailable(error) {
    log.warn(CARDINAL_OFFLINE_STATUS, error);
    setNetworkStatus(CARDINAL_OFFLINE_STATUS);
    setCardinalReachable(false);
}
