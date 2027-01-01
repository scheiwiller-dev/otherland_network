/** Chat timestamps, length limits, and layout helpers for the chat panel. */

import { isCanisterId } from '../nodes/canisterId.js';

export const CHAT_MAX_LENGTH = 500;
export const NARROW_CHAT_QUERY = '(max-width: 1000px)';

/** Motoko Time.now() is nanoseconds; Date expects milliseconds. */
export function messageTimeMs(timestamp) {
    if (typeof timestamp === 'bigint') {
        const asNumber = Number(timestamp);
        return timestamp > 100_000_000_000_000n ? Number(timestamp / 1_000_000n) : asNumber;
    }
    const value = Number(timestamp);
    if (!Number.isFinite(value) || value <= 0) return Date.now();
    return value > 1e14 ? Math.floor(value / 1e6) : value;
}

/**
 * Looks like principal.
 * @param {*} value
 * @returns {*}
 */
export function looksLikePrincipal(value) {
    return isCanisterId(String(value || '').trim());
}

/** Compact principal for chat lines when no username is registered. */
export function shortenPrincipal(principalText) {
    const text = String(principalText || '').trim();
    if (text.length <= 13) return text;
    return `${text.slice(0, 5)}…${text.slice(-3)}`;
}

/** Readable guest label instead of a raw peer id or Anonymous. */
export function formatGuestName(sender) {
    const text = String(sender || '').trim();
    if (!text || /^anonymous$/i.test(text) || /^guest$/i.test(text)) return 'Guest';
    const compact = text.replace(/[^a-zA-Z0-9]/g, '');
    const tail = compact.slice(-4) || text.slice(-4);
    return tail ? `Guest ${tail}` : 'Guest';
}

/**
 * Synchronous chat sender label from already-known names.
 * `names` maps principal text to a username.
 */
export function formatChatSender(sender, {
    names = {},
    ownPrincipal = '',
    ownUsername = '',
} = {}) {
    const text = String(sender || '').trim();
    if (!text || /^anonymous$/i.test(text)) return 'Guest';
    if (ownPrincipal && text === ownPrincipal) {
        const mine = String(ownUsername || '').trim();
        return mine || (looksLikePrincipal(text) ? shortenPrincipal(text) : formatGuestName(text));
    }
    if (names[text]) return names[text];
    if (looksLikePrincipal(text)) return shortenPrincipal(text);
    return formatGuestName(text);
}

/** Canister history is newest-first; the panel renders oldest at the top. */
export function chronologicalHistory(history) {
    if (!Array.isArray(history)) return [];
    return [...history].reverse();
}

/**
 * Validate chat text.
 * @param {object} raw
 * @param {number} maxLength
 * @returns {object}
 */
export function validateChatText(raw, maxLength = CHAT_MAX_LENGTH) {
    const text = String(raw || '').trim();
    if (!text) {
        return { ok: false, text: '', error: 'Enter a message before sending.' };
    }
    if (text.length > maxLength) {
        return {
            ok: false,
            text,
            error: `Messages can be at most ${maxLength} characters.`,
        };
    }
    return { ok: true, text, error: '' };
}

/**
 * Return whether collapse chat by default.
 * @param {*} matchMedia
 * @param {number} viewportWidth
 * @returns {boolean}
 */
export function shouldCollapseChatByDefault(matchMedia, viewportWidth) {
    if (typeof matchMedia === 'function') {
        try {
            return Boolean(matchMedia(NARROW_CHAT_QUERY).matches);
        } catch {
            // Fall through to width.
        }
    }
    return Number(viewportWidth) > 0 && Number(viewportWidth) <= 1000;
}

/**
 * Next unread count.
 * @param {*} current
 * @param {object} options Fields: chatVisible, incoming.
 * @returns {void}
 */
export function nextUnreadCount(current, { chatVisible, incoming }) {
    if (chatVisible || !incoming) return 0;
    return Math.max(0, Number(current) || 0) + 1;
}

/** Hide chat from personally blocked principals. Peer-id senders stay visible. */
export function shouldHideChatSender(sender, blockedUsers) {
    const key = String(sender || '').trim();
    if (!key || !blockedUsers) return false;
    if (typeof blockedUsers.has === 'function') return blockedUsers.has(key);
    return Array.isArray(blockedUsers) && blockedUsers.includes(key);
}

/**
 * Presence diff.
 * @param {Array} previousIds
 * @param {Array} nextIds
 * @returns {object}
 */
export function presenceDiff(previousIds, nextIds) {
    const previous = new Set(previousIds || []);
    const next = new Set(nextIds || []);
    const joined = [...next].filter((id) => !previous.has(id));
    const left = [...previous].filter((id) => !next.has(id));
    return { joined, left };
}
