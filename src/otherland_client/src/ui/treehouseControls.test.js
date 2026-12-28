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
vi.mock('../nodes/nodeManager.js', () => ({
    nodeSettings: {
        nodeType: 0,
        worldConnected: false,
        changeNode: vi.fn(async function changeNode(next) {
            this.nodeType = next.type;
        }),
        togglePeerNetworkAllowed: vi.fn(),
    },
    requestNewCanister: vi.fn(),
    refreshNodeList: vi.fn(),
    getAccessibleCanisters: vi.fn(),
}));
vi.mock('../network/peermesh.js', () => ({
    online: {
        ownID: 'guest-peer',
        remoteID: 'host-peer',
        openPeer: vi.fn(),
        joinRemoteTreehouse: vi.fn(),
    },
}));
vi.mock('../world/animation.js', () => ({ animator: { stop: vi.fn(), start: vi.fn() } }));
vi.mock('../world/movement.js', () => ({ isTouchDevice: false }));
vi.mock('../nodes/canisterIds.js', () => ({ CANISTER_IDS: { OTHERLAND_CLIENT: 'aaaaa-aa' } }));
vi.mock('./gameMenu.js', () => ({ enterViewer: vi.fn() }));
vi.mock('../editor/sceneEditor.js', () => ({ refreshWorldEditButton: vi.fn() }));
vi.mock('../identity/user.js', () => ({ getIdentity: vi.fn() }));
vi.mock('./dialogs.js', () => ({ showNoticeDialog: vi.fn() }));
vi.mock('../world/worldConnectionRuntime.js', () => ({
    connectRemoteTreehouseWorld: vi.fn(async () => {}),
}));

import { initTreehouseControls } from './treehouseControls.js';
import { nodeSettings } from '../nodes/nodeManager.js';
import { online } from '../network/peermesh.js';
import { connectRemoteTreehouseWorld } from '../world/worldConnectionRuntime.js';

describe('TreeHouse invite Connect button', () => {
    beforeEach(() => {
        nodeSettings.nodeType = 0;
        nodeSettings.worldConnected = false;
        nodeSettings.changeNode.mockClear();
        online.joinRemoteTreehouse.mockClear();
        online.openPeer.mockClear();
        connectRemoteTreehouseWorld.mockClear();
    });

    it('connects to the invited TreeHouse without entering the 3D viewport', async () => {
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

        expect(connectRemoteTreehouseWorld).toHaveBeenCalledWith('host-peer');
        expect(online.openPeer).not.toHaveBeenCalled();
    });
});
