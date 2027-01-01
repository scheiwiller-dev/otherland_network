import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../nodes/nodeManager.js', () => ({
    getAdministratorActor: vi.fn(),
}));

vi.mock('../identity/user.js', () => ({
    getIdentity: vi.fn(),
}));

vi.mock('../network/networkStatus.js', () => ({
    reportAdministratorUnavailable: vi.fn(),
}));

vi.mock('./adminClaimDialog.js', () => ({
    initAdminClaimDialog: vi.fn(),
    promptAdminClaim: vi.fn(),
    refreshAdminClaimEntry: vi.fn(async () => {}),
}));

vi.mock('./adminPanel.js', () => ({
    refreshAdminAccess: vi.fn(async () => {}),
}));

import { getAdministratorActor } from '../nodes/nodeManager.js';
import { getIdentity } from '../identity/user.js';
import { reportAdministratorUnavailable } from '../network/networkStatus.js';
import { promptAdminClaim } from './adminClaimDialog.js';
import { claimAdminIfNeeded, describeUpgradeError } from './adminWasm.js';

function identity(text, anonymous = false) {
    return {
        getPrincipal() {
            return {
                isAnonymous: () => anonymous,
                toText: () => text,
            };
        },
    };
}

describe('claimAdminIfNeeded', () => {
    beforeEach(() => {
        getAdministratorActor.mockReset();
        getIdentity.mockReset();
        promptAdminClaim.mockReset();
        reportAdministratorUnavailable.mockReset();
        globalThis.window = { prompt: vi.fn(), alert: vi.fn() };
    });

    it('does not prompt a guest or call Administrator', async () => {
        getIdentity.mockReturnValue(identity('2vxsx-fae', true));
        await expect(claimAdminIfNeeded()).resolves.toBe(false);
        expect(getAdministratorActor).not.toHaveBeenCalled();
        expect(promptAdminClaim).not.toHaveBeenCalled();
        expect(window.prompt).not.toHaveBeenCalled();
    });

    it('skips the dialog when an admin already exists', async () => {
        getIdentity.mockReturnValue(identity('pid-from-ii'));
        getAdministratorActor.mockResolvedValue({ isAdminConfigured: async () => true });
        await expect(claimAdminIfNeeded()).resolves.toBe(true);
        expect(promptAdminClaim).not.toHaveBeenCalled();
        expect(window.prompt).not.toHaveBeenCalled();
    });

    it('opens the in-app dialog when Administrator has no admin', async () => {
        getIdentity.mockReturnValue(identity('pid-from-ii'));
        const actor = { isAdminConfigured: async () => false };
        getAdministratorActor.mockResolvedValue(actor);
        promptAdminClaim.mockResolvedValue(true);
        await expect(claimAdminIfNeeded()).resolves.toBe(true);
        expect(promptAdminClaim).toHaveBeenCalledWith({
            principal: 'pid-from-ii',
            status: expect.objectContaining({ reachable: true, configured: false, actor }),
        });
        expect(window.prompt).not.toHaveBeenCalled();
    });

    it('opens the unreachable dialog when the admin check fails', async () => {
        getIdentity.mockReturnValue(identity('pid-from-ii'));
        getAdministratorActor.mockRejectedValue(new Error('network down'));
        promptAdminClaim.mockResolvedValue(false);
        await expect(claimAdminIfNeeded()).resolves.toBe(false);
        expect(promptAdminClaim).toHaveBeenCalledWith({
            principal: 'pid-from-ii',
            status: { reachable: false, configured: false, actor: null },
        });
        expect(reportAdministratorUnavailable).toHaveBeenCalled();
        expect(window.prompt).not.toHaveBeenCalled();
        expect(window.alert).not.toHaveBeenCalled();
    });
});

describe('upgrade my node errors', () => {
    it('explains that Upgrade needs an existing node canister', () => {
        expect(describeUpgradeError('No canister found for this user.')).toMatch(/Create my node/);
        expect(describeUpgradeError('WASM module not available.')).toMatch(/Upload user_node.wasm/);
        expect(describeUpgradeError('Unauthorized')).toBe('Unauthorized');
    });
});
