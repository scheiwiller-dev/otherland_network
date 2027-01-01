import { describe, expect, it, vi } from 'vitest';
import { Principal } from '@icp-sdk/core/principal';

vi.mock('../nodes/nodeManager.js', () => ({
    getAdministratorActor: vi.fn(),
}));

import { getAdministratorActor } from '../nodes/nodeManager.js';
import {
    blockedPrincipalSet,
    isPersonallyBlocked,
    refreshBlockedUsers,
} from './personalBlocks.js';

describe('personal block helpers', () => {
    it('normalizes principals and hides matching chat senders', () => {
        const blocked = Principal.selfAuthenticating(new Uint8Array(32).fill(3));
        const set = blockedPrincipalSet([blocked, blocked.toText()]);
        expect(isPersonallyBlocked(blocked, set)).toBe(true);
        expect(isPersonallyBlocked('someone-else', set)).toBe(false);
    });

    it('loads blocked users from Administrator', async () => {
        const blocked = Principal.selfAuthenticating(new Uint8Array(32).fill(4));
        getAdministratorActor.mockResolvedValue({
            getBlockedUsers: vi.fn(async () => [blocked]),
        });
        const set = await refreshBlockedUsers();
        expect(set.has(blocked.toText())).toBe(true);
    });
});
