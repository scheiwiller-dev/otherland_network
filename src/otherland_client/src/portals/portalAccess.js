/** Client-side mirror of UserNode getPortals visibility. */

export function canReadNodePortals({
    isPublic = false,
    canReadWorld = false,
    banned = false,
} = {}) {
    if (banned) return false;
    if (isPublic) return true;
    return Boolean(canReadWorld);
}
