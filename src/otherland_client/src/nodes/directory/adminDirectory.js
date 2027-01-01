/** Admin-directory principal parsing and row helpers. */

import { Principal } from '@icp-sdk/core/principal';

/**
 * Parse principal input.
 * @param {*} value
 * @returns {object}
 */
export function parsePrincipalInput(value) {
    const text = String(value || '').trim();
    if (!text) return { ok: false, error: 'Enter a principal.' };
    try {
        return { ok: true, principal: Principal.fromText(text), text };
    } catch {
        return { ok: false, error: 'That principal is not valid.' };
    }
}

/**
 * Parse cycle amount.
 * @param {*} value
 * @returns {object}
 */
export function parseCycleAmount(value) {
    const text = String(value || '').trim().replace(/_/g, '');
    if (!text) return { ok: false, error: 'Enter a cycle amount.' };
    if (!/^\d+$/.test(text)) return { ok: false, error: 'Cycle amount must be a whole number.' };
    const amount = BigInt(text);
    if (amount <= 0n) return { ok: false, error: 'Cycle amount must be greater than zero.' };
    return { ok: true, amount };
}

/**
 * Registered user rows.
 * @param {Array} entries
 * @returns {Array}
 */
export function registeredUserRows(entries) {
    if (!Array.isArray(entries)) return [];
    return entries.map((entry) => {
        const user = Array.isArray(entry) ? entry[0] : entry && entry.user;
        const node = Array.isArray(entry) ? entry[1] : entry && entry.node;
        return {
            user: user && typeof user.toText === 'function' ? user.toText() : String(user || ''),
            node: node && typeof node.toText === 'function' ? node.toText() : String(node || ''),
        };
    }).filter((row) => row.user);
}

/**
 * Format node status.
 * @param {*} status
 * @returns {string}
 */
export function formatNodeStatus(status) {
    if (!status) return 'No node is registered for that principal.';
    const canisterId = status.canisterId && typeof status.canisterId.toText === 'function'
        ? status.canisterId.toText()
        : String(status.canisterId || '');
    const visibility = status.isPublic ? 'Public' : 'Private';
    const cycles = status.cycles == null ? 'unknown' : String(status.cycles);
    return `Canister ${canisterId} · ${visibility} · ${cycles} cycles`;
}

/**
 * Top up confirm message.
 * @param {string} principalText
 * @param {*} amount
 * @returns {*}
 */
export function topUpConfirmMessage(principalText, amount) {
    return `Send ${amount.toString()} cycles from Administrator to the node owned by ${principalText}? This spends Administrator cycles.`;
}

/**
 * Block confirm message.
 * @param {string} principalText
 * @param {*} block
 * @returns {*}
 */
export function blockConfirmMessage(principalText, block) {
    return block
        ? `Block ${principalText}? They will not be able to request a node.`
        : `Unblock ${principalText}? They will be able to request a node again.`;
}

/**
 * Set admin confirm message.
 * @param {string} principalText
 * @returns {*}
 */
export function setAdminConfirmMessage(principalText) {
    return `Transfer Administrator admin rights to ${principalText}? The current admin account will lose admin access unless it is the same principal.`;
}
