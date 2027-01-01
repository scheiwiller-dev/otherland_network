/** Resolve principals to usernames and render person labels in lists. */

import { createLogger } from '../utils/logger.js';
import { USERNAME_CACHE_TTL_MS } from '../nodes/cycleGuards.js';

const log = createLogger('principalLabel');
const usernameCache = new Map();

/**
 * Invalidate username cache.
 * @param {string} principalText
 * @returns {void}
 */
export function invalidateUsernameCache(principalText) {
    if (principalText) usernameCache.delete(String(principalText));
    else usernameCache.clear();
}

/** Username as the main label, principal as the secondary line when a name exists. */
export function personLabel(principalText, nameOpt) {
    const name = nameOpt && nameOpt.length && nameOpt[0] ? String(nameOpt[0]) : '';
    if (!name || name === principalText) {
        return { primary: principalText, secondary: '' };
    }
    return { primary: name, secondary: principalText };
}

/**
 * Lookup person label.
 * @param {*} actor
 * @param {string} principal
 * @returns {Promise<*>}
 * Side effect: Calls a canister actor.
 */
export async function lookupPersonLabel(actor, principal) {
    const principalText = principal.toText();
    const cached = usernameCache.get(principalText);
    if (cached && Date.now() - cached.at < USERNAME_CACHE_TTL_MS) {
        return cached.label;
    }
    try {
        const nameOpt = await actor.getUsername(principal);
        const label = personLabel(principalText, nameOpt);
        if (label.secondary) {
            usernameCache.set(principalText, { at: Date.now(), label });
        }
        return label;
    } catch (error) {
        log.error('Failed to look up username:', error);
        return personLabel(principalText, []);
    }
}

/** Fill an element with the name and, when present, the principal underneath. */
export function renderPerson(parent, label) {
    parent.textContent = '';
    const primary = document.createElement('div');
    primary.textContent = label.primary;
    if (!label.secondary) primary.className = 'principal-id';
    parent.appendChild(primary);
    if (label.secondary) {
        const secondary = document.createElement('div');
        secondary.className = 'principal-id';
        secondary.textContent = label.secondary;
        parent.appendChild(secondary);
    }
}
