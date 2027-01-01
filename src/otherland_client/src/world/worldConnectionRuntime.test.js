import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../runtime/nodeState.js', () => ({
    nodeSettings: {
        worldConnected: false,
        nodeType: 0,
        nodeId: 'TreeHouse',
        remotePeerId: null,
        remoteTreehouseLabel: null,
        nodeOwner: null,
        nodeOwnerPrincipal: null,
        displayNodeConfig: vi.fn(),
        changeNode: vi.fn(async function changeNode(next) {
            this.nodeType = next.type;
            this.nodeId = next.id;
            this.worldConnected = true;
        }),
    },
}));
vi.mock('../treehouse/visitedTreehouses.js', () => ({
    rememberVisitedTreehouse: vi.fn(),
}));
vi.mock('../ui/worldLists.js', () => ({ renderWorldLists: vi.fn() }));
vi.mock('../ui/worldLifecycleUi.js', () => ({ refreshWorldLifecycleButtons: vi.fn() }));
vi.mock('../ui/appTopbar.js', () => ({ refreshAppTopbar: vi.fn() }));
vi.mock('../network/networkSession.js', () => ({ leaveNetworkSession: vi.fn(async () => {}) }));
vi.mock('../network/peermesh.js', () => ({
    online: {
        remoteID: '',
        quickConnect: false,
        connectedPeers: new Map(),
        applyNodePeerRole: vi.fn(),
        joinRemoteTreehouse: vi.fn(),
        removeConnection: vi.fn(),
    },
}));

import { nodeSettings } from '../runtime/nodeState.js';
import { rememberVisitedTreehouse } from '../treehouse/visitedTreehouses.js';
import { leaveNetworkSession } from '../network/networkSession.js';
import {
    connectNetworkNodeWorld,
    connectOwnTreehouseWorld,
    connectRemoteTreehouseWorld,
    disconnectActiveWorld,
    toggleNodeConnection,
} from './worldConnectionRuntime.js';

describe('world connection runtime', () => {
    beforeEach(() => {
        nodeSettings.worldConnected = false;
        nodeSettings.nodeType = 0;
        nodeSettings.nodeId = 'TreeHouse';
        nodeSettings.remotePeerId = null;
        nodeSettings.changeNode.mockClear();
        rememberVisitedTreehouse.mockClear();
        leaveNetworkSession.mockClear();
    });

    it('connects the owner TreeHouse without treating the idle menu as connected', async () => {
        expect(nodeSettings.worldConnected).toBe(false);
        await connectOwnTreehouseWorld();
        expect(nodeSettings.changeNode).toHaveBeenCalledWith(expect.objectContaining({ type: 0, id: 'TreeHouse' }));
        expect(nodeSettings.worldConnected).toBe(true);
    });

    it('disconnects a node before connecting a remote TreeHouse and remembers the visit', async () => {
        await connectNetworkNodeWorld({ canisterId: 'aaaaa-aa', owned: true, owner: 'me' });
        expect(nodeSettings.nodeType).toBe(2);

        await connectRemoteTreehouseWorld('peer-22', { label: 'Ada TreeHouse' });
        expect(leaveNetworkSession).toHaveBeenCalled();
        expect(nodeSettings.nodeType).toBe(1);
        expect(nodeSettings.remotePeerId).toBe('peer-22');
        expect(rememberVisitedTreehouse).toHaveBeenCalledWith(expect.objectContaining({
            peerId: 'peer-22',
            label: 'Ada TreeHouse',
        }));
    });

    it('toggles a connected node back to the registry', async () => {
        await connectNetworkNodeWorld({ canisterId: 'bbbbb-bb', owned: false });
        expect(nodeSettings.worldConnected).toBe(true);
        await toggleNodeConnection({ canisterId: 'bbbbb-bb', owned: false });
        expect(nodeSettings.worldConnected).toBe(false);
        expect(nodeSettings.nodeType).toBe(0);

        await disconnectActiveWorld();
        expect(nodeSettings.worldConnected).toBe(false);
    });
});
