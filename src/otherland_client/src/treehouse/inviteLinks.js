/** Invitation tokens, copy text, and expiry labels for TreeHouse/node invites. */

import { messageTimeMs } from '../social/chatDisplay.js';

/** Motoko invitation expiry is nanoseconds; show a local date for the UI. */
export function formatInviteExpiry(expiration) {
    if (expiration == null || expiration === '' || Number(expiration) <= 0) return 'Expiry unknown';
    const ms = messageTimeMs(expiration);
    if (!Number.isFinite(ms) || ms <= 0) return 'Expiry unknown';
    return `Expires ${new Date(ms).toLocaleString()}`;
}

/**
 * Invite path.
 * @param {number} token
 * @returns {*}
 */
export function invitePath(token) {
    const value = String(token || '').trim();
    return value ? `/?invite=${value}` : '';
}

/**
 * Return whether legacy invite token.
 * @param {number} token
 * @returns {boolean}
 */
export function isLegacyInviteToken(token) {
    return String(token || '').includes('-');
}

/**
 * Invitation token.
 * @param {number} entry
 * @returns {*}
 */
export function invitationToken(entry) {
    if (Array.isArray(entry)) return String(entry[0] || '');
    return String(entry && entry.token ? entry.token : '');
}

/**
 * Invitation record.
 * @param {number} entry
 * @returns {*}
 */
export function invitationRecord(entry) {
    if (Array.isArray(entry)) return entry[1] || {};
    return entry && entry.invitation ? entry.invitation : entry || {};
}

/** Keep expiry visible in the UI, but copy only the clean URL. */
export function inviteCopyText(displayed, fallbackUrl = '') {
    const raw = String(displayed || '').trim();
    const fallback = String(fallbackUrl || '').trim();
    if (!raw) return fallback;
    const withoutExpiry = raw.split(/\s+[·•|]\s+Expir(?:es|y)\b/i)[0].trim();
    const urlMatch = withoutExpiry.match(/https?:\/\/\S+/i);
    if (urlMatch) return urlMatch[0].replace(/[.,;]+$/, '');
    if (withoutExpiry.startsWith('/?') || withoutExpiry.startsWith('?')) return withoutExpiry;
    return fallback || withoutExpiry;
}

/**
 * Friend invite url.
 * @param {number} origin
 * @param {number} token
 * @returns {*}
 */
export function friendInviteUrl(origin, token) {
    const base = String(origin || '').replace(/\/$/, '');
    const path = invitePath(token);
    if (!base || !path) return path;
    return `${base}${path}`;
}
