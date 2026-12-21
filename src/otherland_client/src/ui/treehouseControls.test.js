import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../runtime/sceneContext.js', () => ({
    viewerState: {},
    sceneObjects: [],
    animationMixers: [],
    khetState: {},
}));
vi.mock('../runtime/worldLoader.js', () => ({
    worldController: { loadScene: vi.fn() },
}));
vi.mock('../nodeManager.js', () => ({
    nodeSettings: {
        nodeType: 0,
        changeNode: vi.fn(async function changeNode(next) {
            this.nodeType = next.type;
        }),
        togglePeerNetworkAllowed: vi.fn(),
    },
    requestNewCanister: vi.fn(),
    refreshNodeList: vi.fn(),
    getAccessibleCanisters: vi.fn(),
}));
vi.mock('../peermesh.js', () => ({
    online: {
        ownID: 'guest-peer',
        openPeer: vi.fn(),
        joinRemoteTreehouse: vi.fn(),
    },
}));
vi.mock('../animation.js', () => ({ animator: { stop: vi.fn(), start: vi.fn() } }));
vi.mock('../movement.js', () => ({ isTouchDevice: false }));
vi.mock('../canisterIds.js', () => ({ CANISTER_IDS: { OTHERLAND_CLIENT: 'aaaaa-aa' } }));
vi.mock('./gameMenu.js', () => ({ enterViewer: vi.fn() }));
vi.mock('../editor/sceneEditor.js', () => ({ refreshWorldEditButton: vi.fn() }));
vi.mock('../user.js', () => ({ getIdentity: vi.fn() }));
vi.mock('./dialogs.js', () => ({ showNoticeDialog: vi.fn() }));

import { initTreehouseControls } from './treehouseControls.js';
import { nodeSettings } from '../nodeManager.js';
import { online } from '../peermesh.js';

describe('TreeHouse invite Connect button', () => {
    beforeEach(() => {
        nodeSettings.nodeType = 0;
        nodeSettings.changeNode.mockClear();
        online.joinRemoteTreehouse.mockClear();
        online.openPeer.mockClear();
    });

    it('switches to friend TreeHouse and starts the guest handshake', async () => {
        const listeners = [];
        globalThis.document = {
            getElementById(id) {
                if (id !== 'join-quick-connect') return { addEventListener() {} };
                return {
                    addEventListener(type, fn) {
                        if (type === 'click') listeners.push(fn);
                    },
                };
            },
        };

        initTreehouseControls();
        await listeners[0]();

        expect(nodeSettings.changeNode).toHaveBeenCalledWith({ type: 1, id: 'TreeHouse' });
        expect(online.joinRemoteTreehouse).toHaveBeenCalledTimes(1);
        expect(online.openPeer).not.toHaveBeenCalled();
        expect(nodeSettings.nodeType).toBe(1);
    });
});
