/** Node list headings and owner lines from titles and principal labels. */

import { personLabel } from '../identity/principalLabel.js';

function titleText(value) {
    if (Array.isArray(value)) return value.length ? String(value[0] ?? '').trim() : '';
    return typeof value === 'string' ? value.trim() : '';
}

/** Title when the owner has set one, otherwise the canister id. */
export function nodeHeading(node) {
    const title = titleText(node?.title);
    if (title) return title;
    return node && node.canisterId ? node.canisterId : '';
}

/** Principal subtext when a title is shown as the primary node name. */
export function nodePrincipalSubtext(node) {
    const heading = nodeHeading(node);
    const canisterId = node && node.canisterId ? node.canisterId : '';
    return heading && canisterId && heading !== canisterId ? canisterId : '';
}

/** Owner username when one is registered, otherwise the owner principal. */
export function ownerLine(node) {
    const owner = node && node.owner ? node.owner : '';
    const username = node && node.username && node.username !== owner ? node.username : '';
    const label = personLabel(owner, username ? [username] : []);
    const visibility = node && node.isPublic ? 'Public' : 'Private';
    return `${label.primary} (${visibility})`;
}
