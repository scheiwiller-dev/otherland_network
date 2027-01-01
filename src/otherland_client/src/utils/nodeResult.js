/**
 * Typed UserNode Result helpers.
 * Permanent domain errors stay unretriable and map to in-app copy.
 */

export const PERMANENT_NODE_ERRORS = Object.freeze([
    'unauthorized',
    'notFound',
    'limitReached',
    'invalidInput',
]);

const NODE_ERROR_MESSAGES = Object.freeze({
    unauthorized: 'You are not allowed to do that on this node.',
    notFound: 'That node resource was not found.',
    limitReached: 'This node has reached a limit.',
    invalidInput: 'The request was invalid.',
    conflict: 'This node cannot do that right now.',
    internal: 'The node hit an internal error.',
});

const NODE_ERROR_KEYS = Object.freeze([
    'unauthorized',
    'notFound',
    'limitReached',
    'invalidInput',
    'conflict',
    'internal',
]);

/**
 * Return the typed NodeError variant key, or an empty string.
 * @param {*} err Candid NodeError variant or other failure value.
 * @returns {string}
 */
export function nodeErrorKey(err) {
    if (err == null) return '';
    if (typeof err === 'string') return '';
    if (typeof err !== 'object') return '';
    return NODE_ERROR_KEYS.find((key) => Object.prototype.hasOwnProperty.call(err, key)) || '';
}

/**
 * Map a NodeError or string failure to in-app copy.
 * @param {*} err Candid NodeError variant, string, or null.
 * @returns {string}
 */
export function nodeErrorMessage(err) {
    if (err == null) return 'The node rejected the request.';
    if (typeof err === 'string') return err;
    const key = nodeErrorKey(err);
    if (!key) return 'The node rejected the request.';
    if (key === 'internal') {
        const detail = err.internal;
        if (typeof detail === 'string' && detail.trim()) return detail;
        if (Array.isArray(detail) && detail[0]) return String(detail[0]);
    }
    return NODE_ERROR_MESSAGES[key] || 'The node rejected the request.';
}

/**
 * Return whether a node error should not be retried.
 * @param {*} err Candid NodeError variant or other failure value.
 * @returns {boolean}
 */
export function isPermanentNodeError(err) {
    return PERMANENT_NODE_ERRORS.includes(nodeErrorKey(err));
}

const JOIN_ERROR_MESSAGES = Object.freeze({
    unauthorized: 'Could not join this node. You may be banned or no longer have access.',
    notFound: 'This node was not found or is not initialized.',
    limitReached: 'This node is full. Try again later.',
    invalidInput: 'This node rejected the join request.',
    conflict: 'This node cannot accept a join right now.',
    internal: 'The node hit an internal error while joining.',
});

/** User-facing copy for joinSession failures, keyed by typed node errors. */
export function joinSessionErrorMessage(error) {
    const nodeErr = error?.nodeError || (error && typeof error === 'object' ? error.err : null);
    const key = nodeErrorKey(nodeErr);
    if (key === 'internal') {
        const detail = nodeErrorMessage(nodeErr);
        if (detail && detail !== NODE_ERROR_MESSAGES.internal) return detail;
    }
    if (key && JOIN_ERROR_MESSAGES[key]) return JOIN_ERROR_MESSAGES[key];
    if (error && typeof error === 'object' && error.permanent) {
        return nodeErrorMessage(nodeErr) || error.message || 'Could not join this node.';
    }
    return 'Could not reach this node. Check the connection and try again.';
}

/**
 * Return whether a canister reply is a Candid err Result.
 * @param {*} result Actor return value.
 * @returns {boolean}
 */
export function isNodeErr(result) {
    return Boolean(result && typeof result === 'object' && 'err' in result);
}

/**
 * Return the ok payload of a Candid Result, or throw a typed Error.
 * @param {*} result Actor return value.
 * @returns {*}
 * Side effect: Throws when the Result is err. The error carries nodeError and permanent.
 */
export function unwrapNodeResult(result) {
    if (isNodeErr(result)) {
        const error = new Error(nodeErrorMessage(result.err));
        error.result = result;
        error.nodeError = result.err;
        error.permanent = isPermanentNodeError(result.err);
        throw error;
    }
    if (result && typeof result === 'object' && 'ok' in result) {
        return result.ok;
    }
    return result;
}
