/** Localhost-only deterministic identities for the in-repo Playwright suite. */

import { Ed25519KeyIdentity } from '@icp-sdk/core/identity';
import { isLocalDevHost } from '../network/localDevOverrides.js';

const E2E_USER_RE = /^[a-z][a-z0-9_-]{0,31}$/;

function searchParams(search = typeof location !== 'undefined' ? location.search : '') {
    try {
        return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    } catch {
        return new URLSearchParams();
    }
}

/** 32-byte seed derived from a short e2e user name. Same name always yields the same key. */
export function e2eSeedFor(name) {
    const seed = new Uint8Array(32);
    const text = `otherland-e2e:${String(name || '').trim().toLowerCase()}`;
    for (let i = 0; i < 32; i += 1) {
        seed[i] = (text.charCodeAt(i % text.length) + i * 17) & 0xff;
    }
    return seed;
}

export function normalizeE2eUserName(value) {
    const name = String(value || '').trim().toLowerCase();
    return E2E_USER_RE.test(name) ? name : '';
}

/** Read `e2eUser` only on local replica hosts. Mainnet and preview hosts ignore it. */
export function localE2eUserName({
    hostname,
    search,
} = {}) {
    if (!isLocalDevHost(hostname ?? (typeof location !== 'undefined' ? location.hostname : ''))) {
        return '';
    }
    const params = searchParams(search ?? (typeof location !== 'undefined' ? location.search : ''));
    return normalizeE2eUserName(params.get('e2eUser'));
}

export function e2eIdentityFromName(name) {
    const user = normalizeE2eUserName(name);
    if (!user) return null;
    return Ed25519KeyIdentity.generate(e2eSeedFor(user));
}

/** Deterministic SignIdentity for `?e2eUser=alice`, or null when the override is off. */
export function localE2eIdentity(options = {}) {
    const name = localE2eUserName(options);
    return name ? e2eIdentityFromName(name) : null;
}

export function e2ePrincipalText(name) {
    const identity = e2eIdentityFromName(name);
    return identity ? identity.getPrincipal().toText() : '';
}
