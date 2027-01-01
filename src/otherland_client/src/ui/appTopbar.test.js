import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../runtime/nodeState.js', () => ({
    nodeSettings: {
        nodeType: 0,
        nodeId: 'TreeHouse',
        nodeTitle: '',
        nodeOwner: null,
        remoteTreehouseLabel: null,
        nodeOwnerPrincipal: null,
        availableNodes: [],
        worldConnected: false,
        peerNetworkAllowed: false,
    },
}));
vi.mock('../runtime/userState.js', () => ({
    user: {
        getUserName: () => '',
        getUserPrincipal: () => '2vxsx-fae',
    },
}));
vi.mock('../world/worldRuntime.js', () => ({
    currentLifecycle: () => ({ phase: 'live' }),
}));
vi.mock('../storage/treehouseStore.js', () => ({
    loadTreehouseLifecycle: () => ({ phase: 'live' }),
}));
vi.mock('../network/networkStatus.js', () => ({
    isDirectoryReachable: vi.fn(() => true),
    onDirectoryReachabilityChange: vi.fn(),
}));
vi.mock('../nodes/directory/directoryRegistry.js', () => ({
    getActiveDirectory: vi.fn(() => ({ builtIn: true, label: 'Otherland', name: 'Otherland' })),
    onActiveDirectoryChange: vi.fn(),
}));

import { nodeSettings } from '../runtime/nodeState.js';
import { isDirectoryReachable } from '../network/networkStatus.js';
import { getActiveDirectory } from '../nodes/directory/directoryRegistry.js';
import { currentTopbarTitle, currentWorldStatus } from './appTopbar.js';
import { WORLD_STATUS } from '../world/worldStatus.js';
import { setActiveRegistryName, DEFAULT_REGISTRY_NAME } from '../nodes/directory/registryDisplay.js';

describe('app top bar registry identity', () => {
    beforeEach(() => {
        nodeSettings.worldConnected = false;
        nodeSettings.nodeType = 0;
        isDirectoryReachable.mockReturnValue(true);
        setActiveRegistryName(DEFAULT_REGISTRY_NAME);
        getActiveDirectory.mockReturnValue({ builtIn: true, label: 'Otherland', name: 'Otherland' });
        globalThis.document = {
            getElementById: () => null,
        };
    });

    it('shows Registry: Otherland when idle and the directory is reachable', () => {
        expect(currentTopbarTitle()).toBe('Registry: Otherland');
        expect(currentWorldStatus()).toBe(WORLD_STATUS.ONLINE);
    });

    it('shows Registry: Not connected when the directory is unreachable', () => {
        isDirectoryReachable.mockReturnValue(false);
        expect(currentTopbarTitle()).toBe('Registry: Not connected');
        expect(currentWorldStatus()).toBe(WORLD_STATUS.OFFLINE);
    });

    it('shows the connected TreeHouse title instead of the registry', () => {
        nodeSettings.worldConnected = true;
        nodeSettings.nodeType = 0;
        expect(currentTopbarTitle()).toBe('My TreeHouse');
    });

    it('uses a custom registry name while idle', () => {
        setActiveRegistryName('North Hub');
        getActiveDirectory.mockReturnValue({
            builtIn: false,
            label: 'North Hub',
            name: 'North Hub',
        });
        expect(currentTopbarTitle()).toBe('Registry: North Hub');
    });

    it('shows the active custom directory name on switch and after reload', () => {
        getActiveDirectory.mockReturnValue({
            builtIn: false,
            label: 'Community Directory',
            name: 'Community Directory',
        });
        expect(currentTopbarTitle()).toBe('Registry: Community Directory');
        setActiveRegistryName(DEFAULT_REGISTRY_NAME);
        expect(currentTopbarTitle()).toBe('Registry: Community Directory');
        isDirectoryReachable.mockReturnValue(false);
        expect(currentTopbarTitle()).toBe('Registry: Not connected');
    });

    it('shows a visited TreeHouse label after connecting remotely', () => {
        nodeSettings.worldConnected = true;
        nodeSettings.nodeType = 1;
        nodeSettings.remoteTreehouseLabel = 'Visited 0';
        expect(currentTopbarTitle()).toBe('Visited 0');
    });
});
