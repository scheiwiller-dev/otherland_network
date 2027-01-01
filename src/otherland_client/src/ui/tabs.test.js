import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../nodes/nodeManager.js', () => ({ refreshNodeList: vi.fn() }));
vi.mock('../social/friends.js', () => ({ updateFriendsList: vi.fn() }));
vi.mock('../identity/user.js', () => ({ updateProfileDisplay: vi.fn() }));
vi.mock('./adminPanel.js', () => ({
    refreshAdministratorCycles: vi.fn(),
    refreshAdminDirectory: vi.fn(),
    refreshAuditLog: vi.fn(),
}));
vi.mock('./adminWasm.js', () => ({ refreshAdminNodeStatus: vi.fn() }));

vi.hoisted(() => {
    globalThis.document = {
        querySelectorAll() {
            return [];
        },
    };
});

import { showTab } from './tabs.js';
import { refreshNodeList } from '../nodes/nodeManager.js';
import { updateFriendsList } from '../social/friends.js';
import { refreshAdminDirectory, refreshAuditLog, refreshAdministratorCycles } from './adminPanel.js';

describe('showTab network refresh', () => {
    beforeEach(() => {
        refreshNodeList.mockClear();
        updateFriendsList.mockClear();
        refreshAdminDirectory.mockClear();
        refreshAuditLog.mockClear();
        refreshAdministratorCycles.mockClear();
    });

    it('loads nodes when the network tab is opened', () => {
        showTab('otherland-tab');
        expect(refreshNodeList).toHaveBeenCalledOnce();
        expect(updateFriendsList).toHaveBeenCalledOnce();
    });

    it('can show the TreeHouse menu without contacting Administrator', () => {
        showTab('otherland-tab', { refreshNetwork: false });
        expect(refreshNodeList).not.toHaveBeenCalled();
        expect(updateFriendsList).not.toHaveBeenCalled();
    });

    it('loads admin directory data only when the admin tab is opened', () => {
        showTab('profile-tab');
        expect(refreshAdminDirectory).not.toHaveBeenCalled();
        expect(refreshAuditLog).not.toHaveBeenCalled();
        showTab('admin-tab');
        expect(refreshAdministratorCycles).toHaveBeenCalledOnce();
        expect(refreshAdminDirectory).toHaveBeenCalledOnce();
        expect(refreshAuditLog).toHaveBeenCalledOnce();
    });
});
