/** User-node access modes: public, friends, or allowlist. */

/** Candid variant `{ public: null }` / `{ friends: null }` / `{ allowlist: null }`. */
export function accessModeKey(mode) {
    const value = Array.isArray(mode) ? mode[0] : mode;
    if (!value || typeof value !== 'object') return 'allowlist';
    if ('public' in value || 'public_' in value) return 'public';
    if ('friends' in value) return 'friends';
    return 'allowlist';
}

export function accessModeVariant(key) {
    if (key === 'public') return { public: null };
    if (key === 'friends') return { friends: null };
    return { allowlist: null };
}

export function accessModeLabel(key) {
    if (key === 'public') return 'Public';
    if (key === 'friends') return 'Friends only';
    return 'Allowlist only';
}

export function looksLikePrincipalOrCanister(value) {
    const text = String(value || '').trim();
    return /^[a-z0-9]+(-[a-z0-9]+)+$/.test(text);
}
