/**
 * Bounded retry with exponential backoff for transient network / canister / chunk failures.
 * Permanent auth, permission, and validation errors are never retried.
 */

import { isPermanentNodeError, nodeErrorKey, nodeErrorMessage } from './nodeResult.js';

export const DEFAULT_RETRY_ATTEMPTS = 4;
export const DEFAULT_RETRY_BASE_MS = 250;
export const DEFAULT_RETRY_MAX_MS = 4000;
export const DEFAULT_RETRY_FACTOR = 2;

const TRANSIENT_HINTS = [
    /rate limited/i,
    /timeout/i,
    /timed out/i,
    /unreachable/i,
    /network/i,
    /fetch/i,
    /disconnect/i,
    /temporarily/i,
    /econnreset/i,
    /econnrefused/i,
    /socket/i,
    /503/,
    /502/,
    /504/,
    /ingress/i,
    /replica/i,
    /reject code/i,
    /call failed/i,
    /failed to fetch/i,
    /http/i,
];

const PERMANENT_HINTS = [
    /unauthorized/i,
    /not authorized/i,
    /permission/i,
    /forbidden/i,
    /banned/i,
    /invalid/i,
    /validation/i,
    /anonymous/i,
    /not allowed/i,
    /no longer have access/i,
    /maintenance/i,
    /closed/i,
    /limit reached/i,
    /not found/i,
];

/** Best-effort message from an Error, canister Result, or string. */
export function errorMessage(error) {
    if (error == null) return '';
    if (typeof error === 'string') return error;
    if (typeof error === 'object') {
        if (typeof error.err === 'string') return error.err;
        if (error.err && typeof error.err === 'object') return nodeErrorMessage(error.err);
        if (typeof error.message === 'string' && error.message) return error.message;
        if (nodeErrorKey(error)) return nodeErrorMessage(error);
        if (typeof error.reason === 'string') return error.reason;
    }
    return String(error);
}

/**
 * Return whether a canister reply is a Candid err Result.
 * @param {*} result Actor return value.
 * @returns {boolean}
 */
export function isCanisterErr(result) {
    return Boolean(result && typeof result === 'object' && 'err' in result);
}

/**
 * Return whether a failure should not be retried.
 * @param {*} error Error, Result, or string.
 * @returns {boolean}
 */
export function isPermanentError(error) {
    if (error && typeof error === 'object' && error.permanent === true) return true;
    if (error && typeof error === 'object' && isPermanentNodeError(error.nodeError || error.err)) return true;
    const message = errorMessage(error);
    if (!message) return false;
    if (TRANSIENT_HINTS.some((pattern) => pattern.test(message))) return false;
    return PERMANENT_HINTS.some((pattern) => pattern.test(message));
}

/**
 * Backoff ms.
 * @param {number} attemptIndex
 * @param {object} options Fields: baseMs, maxMs, factor.
 * @returns {void}
 */
export function backoffMs(attemptIndex, {
    baseMs = DEFAULT_RETRY_BASE_MS,
    maxMs = DEFAULT_RETRY_MAX_MS,
    factor = DEFAULT_RETRY_FACTOR,
} = {}) {
    const exp = Math.max(0, Number(attemptIndex) || 0);
    const raw = Number(baseMs) * (Number(factor) ** exp);
    return Math.min(Number(maxMs) || DEFAULT_RETRY_MAX_MS, Math.max(0, raw));
}

function defaultSleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry a transient async operation with bounded exponential backoff.
 * @param {Function} fn Operation to run.
 * @param {object} options Retry limits and delay settings.
 * @returns {Promise<*>} Result of fn.
 * Side effect: Waits between attempts. Permanent errors throw immediately.
 */
export async function withRetry(fn, {
    attempts = DEFAULT_RETRY_ATTEMPTS,
    baseMs = DEFAULT_RETRY_BASE_MS,
    maxMs = DEFAULT_RETRY_MAX_MS,
    factor = DEFAULT_RETRY_FACTOR,
    sleep = defaultSleep,
    isPermanent = isPermanentError,
    onRetry = null,
} = {}) {
    const maxAttempts = Math.max(1, Number(attempts) || 1);
    let lastError;
    for (let index = 0; index < maxAttempts; index += 1) {
        try {
            return await fn({ attempt: index + 1, attempts: maxAttempts });
        } catch (error) {
            lastError = error;
            const permanent = typeof isPermanent === 'function' ? isPermanent(error) : isPermanentError(error);
            if (permanent || index === maxAttempts - 1) break;
            const delay = backoffMs(index, { baseMs, maxMs, factor });
            if (typeof onRetry === 'function') {
                try { onRetry({ attempt: index + 1, attempts: maxAttempts, delay, error }); } catch { /* ignore */ }
            }
            await sleep(delay);
        }
    }
    throw lastError;
}

/**
 * Retry a canister call, unwrapping Candid Results when present.
 * @param {Function} fn Actor call.
 * @param {object} options Retry settings.
 * @returns {Promise<*>}
 * Side effect: Repeats the canister call on transient failures.
 */
export async function withCanisterRetry(fn, options = {}) {
    return withRetry(async (meta) => {
        const result = await fn(meta);
        if (isCanisterErr(result)) {
            const error = new Error(errorMessage(result) || 'Canister call failed');
            error.result = result;
            throw error;
        }
        return result;
    }, options);
}
