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

export function nodeErrorKey(err) {
    if (err == null) return '';
    if (typeof err === 'string') return '';
    if (typeof err !== 'object') return '';
    return NODE_ERROR_KEYS.find((key) => Object.prototype.hasOwnProperty.call(err, key)) || '';
}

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

export function isPermanentNodeError(err) {
    return PERMANENT_NODE_ERRORS.includes(nodeErrorKey(err));
}

export function isNodeErr(result) {
    return Boolean(result && typeof result === 'object' && 'err' in result);
}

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
