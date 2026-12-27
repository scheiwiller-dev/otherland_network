/** Diff owned-node access so an invite dialog can grant and revoke in one save. */

import { friendHasAccess, nodePickerLabel, principalKey } from './friendNodes.js';

export function nodeAccessState(node, friend, allowedUsers) {
    const isPublic = Boolean(node?.isPublic);
    const invited = friendHasAccess(friend, allowedUsers);
    return {
        canisterId: node?.canisterId || '',
        title: nodePickerLabel(node),
        isPublic,
        invited,
        hasAccess: isPublic || invited,
        label: isPublic ? 'Public' : (invited ? 'Current access' : ''),
    };
}

export function accessDiff(previousIds, nextIds) {
    const previous = new Set((previousIds || []).map(principalKey).filter(Boolean));
    const next = new Set((nextIds || []).map(principalKey).filter(Boolean));
    return {
        grant: [...next].filter((id) => !previous.has(id)),
        revoke: [...previous].filter((id) => !next.has(id)),
    };
}
