/** Friends HUD sorting and short status/invite copy. */

const HUD_STATUS_RANK = { online: 0, away: 1, offline: 2 };

/**
 * Sort friends hud entries.
 * @param {Array} entries
 * @returns {Array}
 */
export function sortFriendsHudEntries(entries) {
    return [...(entries || [])].sort((left, right) => {
        const leftRank = HUD_STATUS_RANK[left?.status] ?? 3;
        const rightRank = HUD_STATUS_RANK[right?.status] ?? 3;
        if (leftRank !== rightRank) return leftRank - rightRank;
        return String(left?.label || '').localeCompare(String(right?.label || ''));
    });
}

/**
 * Invite accept message.
 * @param {string} inviterLabel
 * @returns {*}
 */
export function inviteAcceptMessage(inviterLabel) {
    const name = String(inviterLabel || '').trim();
    return name ? `Accept friend request from ${name}?` : 'Accept friend request?';
}

/**
 * Action failure message.
 * @param {*} error
 * @param {string} fallback
 * @returns {*}
 */
export function actionFailureMessage(error, fallback = 'Request failed') {
    if (error && typeof error === 'object' && 'err' in error) return String(error.err);
    if (error && error.message) return String(error.message);
    if (typeof error === 'string' && error.trim()) return error;
    return fallback;
}
