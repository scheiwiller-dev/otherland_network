/** Administrator audit-log rows and paging for the admin panel. */

import { messageTimeMs } from '../social/chatDisplay.js';

export const AUDIT_PAGE_SIZE = 20;

/**
 * Audit log rows.
 * @param {Array} entries
 * @returns {Array}
 */
export function auditLogRows(entries) {
    if (!Array.isArray(entries)) return [];
    return entries.map((entry) => {
        const user = entry && entry.user;
        const userText = user && typeof user.toText === 'function' ? user.toText() : String(user || '');
        const timestamp = entry && entry.timestamp;
        return {
            time: new Date(messageTimeMs(timestamp)).toLocaleString(),
            user: userText,
            action: String(entry && entry.action ? entry.action : ''),
            details: String(entry && entry.details ? entry.details : ''),
        };
    });
}

/**
 * Next audit offset.
 * @param {number} currentOffset
 * @param {number} pageSize
 * @param {*} received
 * @returns {*}
 */
export function nextAuditOffset(currentOffset, pageSize, received) {
    const offset = Math.max(0, Number(currentOffset) || 0);
    const size = Math.max(1, Number(pageSize) || AUDIT_PAGE_SIZE);
    if (!received) return offset;
    return offset + size;
}
