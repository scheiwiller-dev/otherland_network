/** Directory reachability state and Administrator-unavailable reporting. */

import { createLogger } from '../utils/logger.js';
import { CANISTER_IDS } from '../nodes/canisterIds.js';

const log = createLogger('networkStatus');

/** Calm copy for the Nodes tab when the active directory cannot be reached. TreeHouse stays usable. */
export const DIRECTORY_OFFLINE_STATUS =
    'Network features are offline. TreeHouse still works without the directory.';

/** @deprecated Use DIRECTORY_OFFLINE_STATUS. Kept so Administrator call sites stay readable. */
export const ADMINISTRATOR_OFFLINE_STATUS = DIRECTORY_OFFLINE_STATUS;

let directoryReachable = Boolean(CANISTER_IDS.ADMINISTRATOR);
const reachabilityListeners = new Set();

function emitReachability() {
    for (const listener of reachabilityListeners) {
        try { listener(directoryReachable); } catch { /* ignore listener errors */ }
    }
}

/**
 * Return whether directory reachable.
 * @returns {boolean}
 */
export function isDirectoryReachable() {
    return Boolean(directoryReachable);
}

/**
 * Set directory reachable.
 * @param {*} reachable
 * @returns {*}
 */
export function setDirectoryReachable(reachable) {
    const next = Boolean(reachable);
    if (directoryReachable === next) return directoryReachable;
    directoryReachable = next;
    emitReachability();
    return directoryReachable;
}

/**
 * On directory reachability change.
 * @param {*} listener
 * @returns {*}
 */
export function onDirectoryReachabilityChange(listener) {
    if (typeof listener === 'function') reachabilityListeners.add(listener);
    return () => reachabilityListeners.delete(listener);
}

/**
 * Set network status.
 * @param {string} message
 * @returns {void}
 * Side effect: Touches the DOM.
 */
export function setNetworkStatus(message) {
    const el = typeof document !== 'undefined' ? document.getElementById('network-status') : null;
    if (el) el.textContent = message || '';
}

/**
 * Clear network status.
 * @returns {void}
 */
export function clearNetworkStatus() {
    setNetworkStatus('');
    setDirectoryReachable(true);
}

/**
 * Report directory unavailable.
 * @param {*} error
 * @returns {void}
 */
export function reportDirectoryUnavailable(error) {
    log.warn(DIRECTORY_OFFLINE_STATUS, error);
    setNetworkStatus(DIRECTORY_OFFLINE_STATUS);
    setDirectoryReachable(false);
}

export const isAdministratorReachable = isDirectoryReachable;
export const setAdministratorReachable = setDirectoryReachable;
export const onAdministratorReachabilityChange = onDirectoryReachabilityChange;
export const reportAdministratorUnavailable = reportDirectoryUnavailable;
