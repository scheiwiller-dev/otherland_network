import { getCardinalActor } from './nodeManager.js';
import { CARDINAL_CALL_TIMEOUT_MS, CARDINAL_UNREACHABLE, withTimeout } from './network.js';

let blocked = new Set();

export function blockedPrincipalSet(users) {
    return new Set(
        (users || [])
            .map((user) => (user && typeof user.toText === 'function' ? user.toText() : String(user || '')))
            .filter(Boolean),
    );
}

export function isPersonallyBlocked(sender, blockedUsers = blocked) {
    const key = sender && typeof sender.toText === 'function' ? sender.toText() : String(sender || '');
    return Boolean(key) && blockedUsers.has(key);
}

export function currentBlockedUsers() {
    return blocked;
}

export async function refreshBlockedUsers() {
    try {
        const actor = await getCardinalActor();
        if (!actor || typeof actor.getBlockedUsers !== 'function') {
            blocked = new Set();
            return blocked;
        }
        const users = await withTimeout(
            actor.getBlockedUsers(),
            CARDINAL_CALL_TIMEOUT_MS,
            CARDINAL_UNREACHABLE,
        );
        blocked = blockedPrincipalSet(users);
        return blocked;
    } catch {
        return blocked;
    }
}
