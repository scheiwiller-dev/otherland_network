/** Register, recover, and apply the signed-in username on Administrator. */

/** Text from a Motoko `#err`, or null when the call did not fail that way. */
export function usernameResultError(result) {
    if (result && typeof result === 'object' && 'err' in result) {
        return String(result.err);
    }
    return null;
}

/**
 * Save a username.
 * No actor yet: keep the name locally so it can be sent once a node id exists.
 * `#err`: leave the stored name unchanged and return the canister text.
 */
export async function registerUsernameOnAdministrator(name, { administrator, principal } = {}) {
    if (!administrator || typeof administrator.registerUsername !== 'function' || !name || !principal) {
        return { ok: false, skipped: true };
    }
    const userPrincipal = typeof principal === 'string'
        ? principal
        : (principal.toText ? principal.toText() : String(principal));
    try {
        const result = await administrator.registerUsername(name, principal);
        const message = usernameResultError(result);
        if (message != null) return { ok: false, message };
        return { ok: true, principal: userPrincipal };
    } catch (error) {
        return { ok: false, message: error && error.message ? error.message : 'Could not register username' };
    }
}

function candidOptionalText(value) {
    if (Array.isArray(value)) return value.length ? String(value[0] || '').trim() : '';
    if (typeof value === 'string') return value.trim();
    return '';
}

/** Username already registered on Administrator for this principal, or null. */
export async function recoverRegisteredUsername({ administrator, principal } = {}) {
    if (!administrator || !principal || typeof administrator.getUsername !== 'function') {
        return null;
    }
    try {
        const existing = await administrator.getUsername(principal);
        const current = candidOptionalText(existing);
        return current || null;
    } catch {
        return null;
    }
}

/**
 * Ensure administrator username.
 * @param {object} options Fields: administrator, principal, storage, username.
 * @returns {Promise<void>}
 */
export async function ensureAdministratorUsername({
    administrator,
    principal,
    storage,
    username,
} = {}) {
    const name = String(username || storage?.getItem?.('username') || '').trim();
    if (!name || !administrator || !principal) return { ok: false, skipped: true };
    if (typeof administrator.getUsername === 'function') {
        try {
            const existing = await administrator.getUsername(principal);
            const current = existing && existing.length ? existing[0] : (typeof existing === 'string' ? existing : '');
            if (current) return { ok: true, already: true };
        } catch {
            // Fall through and try to register.
        }
    }
    return registerUsernameOnAdministrator(name, { administrator, principal });
}

/**
 * Apply username.
 * @param {string} newName
 * @param {object} options Fields: actor, storage, user, administrator, principal.
 * @returns {Promise<void>}
 */
export async function applyUsername(newName, { actor, storage, user, administrator, principal }) {
    if (!actor) {
        storage.setItem('username', newName);
        storage.removeItem('usernameSynced');
        user.setUserName(newName);
        if (administrator && principal) {
            await registerUsernameOnAdministrator(newName, { administrator, principal });
        }
        return { ok: true };
    }

    const result = await actor.setUsername(newName);
    const message = usernameResultError(result);
    if (message != null) {
        return { ok: false, message };
    }

    storage.setItem('username', newName);
    storage.setItem('usernameSynced', newName);
    user.setUserName(newName);
    return { ok: true };
}

/**
 * Send the local username to the user node once.
 * Skips when that name was already saved, or when the node already has a username.
 */
export async function syncPendingUsername({ actor, storage, notify }) {
    if (!actor) return;
    const stored = storage.getItem('username');
    if (!stored || storage.getItem('usernameSynced') === stored) return;

    const existing = await actor.getUsername();
    const current = existing && existing.length ? existing[0] : null;
    if (current) {
        if (current === stored) storage.setItem('usernameSynced', stored);
        return;
    }

    const result = await actor.setUsername(stored);
    const message = usernameResultError(result);
    if (message != null) {
        if (notify) notify(message);
        return;
    }
    storage.setItem('usernameSynced', stored);
}
