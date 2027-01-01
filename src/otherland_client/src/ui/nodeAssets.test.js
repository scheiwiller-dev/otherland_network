import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Principal } from '@icp-sdk/core/principal';

const nodeId = 'aaaaa-aa';
const userId = '2vxsx-fae';
const friendPrincipal = Principal.selfAuthenticating(new Uint8Array(32).fill(7));
const friendId = friendPrincipal.toText();

vi.mock('../world/khet.js', () => {
    const editor = {
        currentEditingKhetId: null,
        editFormSnapshot: null,
    };
    return {
        editor,
        khetController: { khets: {}, clearKhet: vi.fn(), getKhet: vi.fn() },
        clearAllKhets: vi.fn(),
        updateKhetTable: vi.fn(),
        changekhetEditorDrawer: vi.fn(),
        saveToCache: vi.fn(),
        get currentEditingKhetId() { return editor.currentEditingKhetId; },
        get editFormSnapshot() { return editor.editFormSnapshot; },
        clearCurrentEditingKhetId: vi.fn(() => {
            editor.currentEditingKhetId = null;
            editor.editFormSnapshot = null;
        }),
    };
});

vi.mock('../nodes/nodeManager.js', () => ({
    nodeSettings: { nodeId: 'aaaaa-aa', nodeType: 2, localKhets: {}, saveLocalKhets: vi.fn() },
    getAdministratorActor: vi.fn(),
    getUserNodeActor: vi.fn(),
    refreshNodeList: vi.fn(),
    invalidateAccessibleCanistersCache: vi.fn(),
}));

vi.mock('../identity/user.js', () => ({
    user: { getUserPrincipal: () => '2vxsx-fae' },
}));

vi.mock('./tabs.js', () => ({ showTab: vi.fn() }));

vi.mock('./dialogs.js', () => ({
    showNoticeDialog: vi.fn(async () => {}),
    showConfirmDialog: vi.fn(async () => true),
}));

import { initNodeAssets } from './nodeAssets.js';
import { initNodeSettings } from './nodeSettings.js';
import { getAdministratorActor, getUserNodeActor, nodeSettings, refreshNodeList } from '../nodes/nodeManager.js';
import * as khetApi from '../world/khet.js';
import { showNoticeDialog } from './dialogs.js';

function createElement(tag) {
    const listeners = {};
    let checked = false;
    const element = {
        tag,
        id: '',
        disabled: false,
        textContent: '',
        value: '',
        dataset: {},
        style: { display: '' },
        children: [],
        _html: '',
        classList: { add() {}, remove() {} },
        change() {
            (listeners.change || []).forEach((fn) => fn({ type: 'change', target: element }));
        },
        addEventListener(type, fn) {
            (listeners[type] ||= []).push(fn);
        },
        appendChild(child) {
            this.children.push(child);
            return child;
        },
        click() {
            return Promise.all((listeners.click || []).map((fn) => fn({ type: 'click', target: element })));
        },
    };
    Object.defineProperty(element, 'innerHTML', {
        get() { return this._html; },
        set(value) {
            this._html = value;
            this.children = [];
        },
    });
    Object.defineProperty(element, 'checked', {
        get() { return checked; },
        set(value) {
            const next = Boolean(value);
            if (next === checked) return;
            checked = next;
            (listeners.change || []).forEach((fn) => fn({ type: 'change', target: element }));
        },
    });
    return element;
}

function installDom() {
    const elements = {};
    const ids = [
        'node-settings-btn',
        'public-toggle',
        'allowed-users-list',
        'friends-dropdown',
        'add-friend-access-btn',
        'discard-edit-btn',
        'save-edit-btn',
        'edit-group',
        'upload-group',
        'pos-x',
        'pos-y',
        'pos-z',
        'scale-x',
        'scale-y',
        'scale-z',
        'rot-x',
        'rot-y',
        'rot-z',
        'node-title-input',
        'node-title-error',
        'save-node-title-btn',
        'allow-all-friends-btn',
        'node-friends-access-list',
        'node-access-mode',
        'allowlist-identifier-input',
        'add-allowlist-btn',
        'node-access-requests',
        'request-node-access-input',
        'request-node-access-btn',
    ];
    for (const id of ids) {
        const element = createElement(id === 'allowed-users-list' ? 'ul' : 'div');
        element.id = id;
        elements[id] = element;
    }
    elements['node-access-mode'].value = 'allowlist';
    globalThis.document = {
        getElementById(id) { return elements[id] || null; },
        createElement,
    };
    return elements;
}

async function flush() {
    for (let i = 0; i < 20; i++) await Promise.resolve();
}

describe('node settings access', () => {
    let elements;
    let actor;
    let isPublic;
    let accessMode;

    beforeEach(() => {
        elements = installDom();
        showNoticeDialog.mockClear();
        isPublic = false;
        accessMode = { allowlist: null };
        nodeSettings.nodeId = nodeId;
        nodeSettings.nodeType = 2;
        actor = {
            addAllowed: vi.fn(async () => ({ ok: null })),
            addAllowedUser: vi.fn(async () => ({ ok: null })),
            removeAllowed: vi.fn(async () => ({ ok: null })),
            setNodeVisibility: vi.fn(async (next) => {
                isPublic = next;
                accessMode = next ? { public: null } : { allowlist: null };
            }),
            getNodeVisibility: vi.fn(async () => [isPublic]),
            getAllowedUsers: vi.fn(async () => [Principal.fromText(userId), friendPrincipal]),
            getFriends: vi.fn(async () => [friendPrincipal]),
            getNodeTitle: vi.fn(async () => ['Dock']),
            setNodeTitle: vi.fn(async () => ({ ok: null })),
            getNodeAccessMode: vi.fn(async () => [accessMode]),
            setNodeAccessMode: vi.fn(async (mode) => {
                accessMode = mode;
                isPublic = Boolean(mode && mode.public !== undefined);
                return { ok: null };
            }),
            getNodeAccessRequests: vi.fn(async () => []),
            respondToNodeAccessRequest: vi.fn(async () => ({ ok: null })),
            resolveUsername: vi.fn(async () => [friendPrincipal]),
            requestNodeAccess: vi.fn(async () => ({ ok: null })),
        };
        getAdministratorActor.mockReset();
        getAdministratorActor.mockResolvedValue(actor);
        initNodeAssets();
        initNodeSettings();
    });

    async function openSettings() {
        await elements['node-settings-btn'].click();
    }

    function removeButton() {
        const row = elements['allowed-users-list'].children.find((li) =>
            li.children.some((child) => child.textContent === 'Remove')
        );
        return row.children.find((child) => child.textContent === 'Remove');
    }

    async function reloadsAfter(run) {
        const before = actor.getAllowedUsers.mock.calls.length;
        await run();
        await flush();
        return actor.getAllowedUsers.mock.calls.length - before;
    }

    it('adds the selected friend with addAllowedUser and reloads the list', async () => {
        await openSettings();
        elements['friends-dropdown'].value = friendId;

        const reloads = await reloadsAfter(() => elements['add-friend-access-btn'].click());

        expect(actor.addAllowed).not.toHaveBeenCalled();
        expect(actor.addAllowedUser).toHaveBeenCalledTimes(1);
        const [nodeArg, userArg] = actor.addAllowedUser.mock.calls[0];
        expect(nodeArg.toText()).toBe(nodeId);
        expect(userArg.toText()).toBe(friendId);
        expect(reloads).toBe(1);
        expect(showNoticeDialog).not.toHaveBeenCalled();
    });

    it('shows addAllowedUser #err and does not reload', async () => {
        actor.addAllowedUser.mockResolvedValue({ err: 'Not the owner of this node' });
        await openSettings();
        elements['friends-dropdown'].value = friendId;

        const reloads = await reloadsAfter(() => elements['add-friend-access-btn'].click());

        expect(showNoticeDialog).toHaveBeenCalledWith({ title: 'Node', message: 'Error: Not the owner of this node' });
        expect(reloads).toBe(0);
    });

    it('shows an error when no node is connected', async () => {
        nodeSettings.nodeId = null;
        elements['friends-dropdown'].value = friendId;

        await elements['add-friend-access-btn'].click();

        expect(showNoticeDialog).toHaveBeenCalledWith({ title: 'Node', message: 'Error: Not connected to a node' });
        expect(actor.addAllowedUser).not.toHaveBeenCalled();
    });

    it('shows removeAllowed #err and does not reload', async () => {
        actor.removeAllowed.mockResolvedValue({ err: 'No canister found for this user.' });
        await openSettings();

        const reloads = await reloadsAfter(() => removeButton().click());

        expect(actor.removeAllowed).toHaveBeenCalledTimes(1);
        expect(actor.removeAllowed.mock.calls[0][0].toText()).toBe(friendId);
        expect(showNoticeDialog).toHaveBeenCalledWith({ title: 'Node', message: 'Error: No canister found for this user.' });
        expect(reloads).toBe(0);
    });

    it('reloads the allow-list after a successful remove', async () => {
        await openSettings();

        const reloads = await reloadsAfter(() => removeButton().click());

        expect(actor.removeAllowed).toHaveBeenCalledTimes(1);
        expect(reloads).toBe(1);
        expect(showNoticeDialog).not.toHaveBeenCalled();
    });

    it('shows a public-toggle #err, restores the checkbox, and does not reload', async () => {
        actor.setNodeVisibility.mockResolvedValue({ err: 'No canister found for this user.' });
        await openSettings();

        const reloads = await reloadsAfter(() => {
            elements['public-toggle'].checked = true;
        });

        expect(actor.setNodeVisibility).toHaveBeenCalledTimes(1);
        expect(actor.setNodeVisibility).toHaveBeenCalledWith(true);
        expect(elements['public-toggle'].checked).toBe(false);
        expect(showNoticeDialog).toHaveBeenCalledWith({ title: 'Node', message: 'Error: No canister found for this user.' });
        expect(reloads).toBe(0);
    });

    it('updates visibility and reloads after a successful public toggle', async () => {
        await openSettings();

        const reloads = await reloadsAfter(() => {
            elements['public-toggle'].checked = true;
        });

        expect(actor.setNodeVisibility).toHaveBeenCalledWith(true);
        expect(elements['public-toggle'].checked).toBe(true);
        expect(reloads).toBe(1);
        expect(showNoticeDialog).not.toHaveBeenCalled();
    });

    it('shows a thrown visibility error and restores the checkbox', async () => {
        actor.setNodeVisibility.mockRejectedValue(new Error('network down'));
        await openSettings();

        const reloads = await reloadsAfter(() => {
            elements['public-toggle'].checked = true;
        });

        expect(showNoticeDialog).toHaveBeenCalledWith({ title: 'Node', message: 'Error: network down' });
        expect(elements['public-toggle'].checked).toBe(false);
        expect(reloads).toBe(0);
    });

    it('loads the saved title and writes a trimmed title', async () => {
        await openSettings();
        expect(elements['node-title-input'].value).toBe('Dock');

        elements['node-title-input'].value = '  North dock  ';
        refreshNodeList.mockClear();
        await elements['save-node-title-btn'].click();
        await flush();

        expect(actor.setNodeTitle).toHaveBeenCalledWith('North dock');
        expect(refreshNodeList).toHaveBeenCalled();
        expect(elements['node-title-error'].textContent).toBe('');
    });

    it('shows setNodeTitle #err in the settings form', async () => {
        actor.setNodeTitle.mockResolvedValue({ err: 'No node for this account' });
        elements['node-title-input'].value = 'Dock';
        refreshNodeList.mockClear();

        await elements['save-node-title-btn'].click();
        await flush();

        expect(elements['node-title-error'].textContent).toBe('No node for this account');
        expect(refreshNodeList).not.toHaveBeenCalled();
    });

    it('saves own-node pose with updateKhetMetadata and shows #err', async () => {
        const khet = {
            khetId: 'khet-1',
            khetType: 'SceneObject',
            gltfDataSize: 4,
            gltfDataRef: [],
            position: [1, 2, 3],
            originalSize: [1, 1, 1],
            scale: [1, 1, 1],
            rotation: [0, 0, 0],
            textures: [],
            animations: [],
            code: [],
            hash: 'abc',
        };
        khetApi.editor.currentEditingKhetId = khet.khetId;
        khetApi.khetController.getKhet.mockReturnValue(khet);
        const nodeActor = {
            updateKhetMetadata: vi.fn(async () => ({ err: 'Unauthorized' })),
        };
        getUserNodeActor.mockResolvedValue(nodeActor);
        elements['pos-x'].value = '9';
        elements['pos-y'].value = '8';
        elements['pos-z'].value = '7';
        elements['scale-x'].value = '2';
        elements['scale-y'].value = '2';
        elements['scale-z'].value = '2';
        elements['rot-x'].value = '0';
        elements['rot-y'].value = '90';
        elements['rot-z'].value = '0';

        await elements['save-edit-btn'].click();

        expect(nodeActor.updateKhetMetadata).toHaveBeenCalledTimes(1);
        const [id, metadata] = nodeActor.updateKhetMetadata.mock.calls[0];
        expect(id).toBe('khet-1');
        expect(metadata.position).toEqual([9, 8, 7]);
        expect(metadata.scale).toEqual([2, 2, 2]);
        expect(metadata.rotation[0][1]).toBeCloseTo(Math.PI / 2);
        expect(showNoticeDialog).toHaveBeenCalledWith({ title: 'Node', message: 'Error: Unauthorized' });
        expect(khet.position).toEqual([1, 2, 3]);

        nodeActor.updateKhetMetadata.mockResolvedValue({ ok: null });
        await elements['save-edit-btn'].click();
        expect(khet.position).toEqual([9, 8, 7]);
        expect(khet.scale).toEqual([2, 2, 2]);
        expect(khet.rotation[1]).toBeCloseTo(Math.PI / 2);
    });

    it('allows every friend who is not already on the allow-list', async () => {
        const otherFriend = Principal.selfAuthenticating(new Uint8Array(32).fill(9));
        actor.getFriends.mockResolvedValue([friendPrincipal, otherFriend]);
        actor.getAllowedUsers.mockResolvedValue([Principal.fromText(userId), friendPrincipal]);
        await openSettings();

        await elements['allow-all-friends-btn'].click();
        await flush();

        expect(actor.addAllowedUser).toHaveBeenCalledTimes(1);
        expect(actor.addAllowedUser.mock.calls[0][1].toText()).toBe(otherFriend.toText());
        expect(showNoticeDialog).toHaveBeenCalledWith({
            title: 'Node',
            message: '1 friend can now visit this node.',
        });
    });

    it('allows missing friends in one addAllowedUsers batch when the canister supports it', async () => {
        const otherFriend = Principal.selfAuthenticating(new Uint8Array(32).fill(9));
        actor.getFriends.mockResolvedValue([friendPrincipal, otherFriend]);
        actor.getAllowedUsers.mockResolvedValue([Principal.fromText(userId), friendPrincipal]);
        actor.addAllowedUsers = vi.fn(async () => ({ ok: 1n }));
        await openSettings();

        await elements['allow-all-friends-btn'].click();
        await flush();

        expect(actor.addAllowedUsers).toHaveBeenCalledTimes(1);
        expect(actor.addAllowedUser).not.toHaveBeenCalled();
        expect(actor.addAllowedUsers.mock.calls[0][1].map((principal) => principal.toText())).toEqual([otherFriend.toText()]);
        expect(showNoticeDialog).toHaveBeenCalledWith({
            title: 'Node',
            message: '1 friend can now visit this node.',
        });
    });

    it('adds a non-friend to the allowlist by username', async () => {
        await openSettings();
        elements['allowlist-identifier-input'].value = 'Ada';
        const reloads = await reloadsAfter(() => elements['add-allowlist-btn'].click());
        expect(actor.resolveUsername).toHaveBeenCalledWith('Ada');
        expect(actor.addAllowedUser).toHaveBeenCalledTimes(1);
        expect(actor.addAllowedUser.mock.calls[0][1].toText()).toBe(friendId);
        expect(reloads).toBe(1);
    });

    it('sets friends-only access mode from Node Settings', async () => {
        await openSettings();
        expect(elements['node-access-mode'].value).toBe('allowlist');
        const reloads = await reloadsAfter(() => {
            elements['node-access-mode'].value = 'friends';
            return elements['node-access-mode'].change();
        });
        expect(actor.setNodeAccessMode).toHaveBeenCalledWith({ friends: null });
        expect(reloads).toBe(1);
    });

    it('does not call addAllowedUser when every friend already has access', async () => {
        await openSettings();
        await elements['allow-all-friends-btn'].click();
        await flush();
        expect(actor.addAllowedUser).not.toHaveBeenCalled();
        expect(showNoticeDialog).toHaveBeenCalledWith({
            title: 'Node',
            message: 'Every friend already has access to this node.',
        });
    });

    it('restores the pose captured when Edit was clicked', async () => {
        khetApi.editor.editFormSnapshot = {
            position: [4, 5, 6],
            rotation: [0, 0, 0],
            scale: [2, 3, 4],
        };
        elements['pos-x'].value = '0';
        elements['pos-y'].value = '0';
        elements['pos-z'].value = '0';

        await elements['discard-edit-btn'].click();

        expect(elements['pos-x'].value).toBe(4);
        expect(elements['pos-y'].value).toBe(5);
        expect(elements['pos-z'].value).toBe(6);
        expect(elements['scale-x'].value).toBe(2);
        expect(elements['scale-y'].value).toBe(3);
        expect(elements['scale-z'].value).toBe(4);
    });
});
