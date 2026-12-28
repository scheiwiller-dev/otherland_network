import { describe, expect, it } from 'vitest';
import {
    CONNECTION_KIND,
    connectButtonLabel,
    idleConnection,
    isConnectedToNode,
    isConnectedToOwnTreehouse,
    isConnectedToRemoteTreehouse,
    snapshotFromSettings,
    transitionConnection,
} from './worldConnection.js';

describe('Connect / Disconnect transitions', () => {
    it('starts on the registry with no world connected', () => {
        const idle = idleConnection();
        expect(idle.kind).toBe(CONNECTION_KIND.REGISTRY);
        expect(idle.worldConnected).toBe(false);
        expect(connectButtonLabel(false)).toBe('Connect');
        expect(connectButtonLabel(true)).toBe('Disconnect');
    });

    it('connects a TreeHouse, then a node, disconnecting the previous world', () => {
        const treehouse = transitionConnection(idleConnection(), { type: 'connect-own-treehouse' });
        expect(treehouse.next.worldConnected).toBe(true);
        expect(isConnectedToOwnTreehouse(treehouse.next)).toBe(true);

        const remote = transitionConnection(treehouse.next, {
            type: 'connect-remote-treehouse',
            peerId: 'peer-1',
        });
        expect(remote.switched).toBe(true);
        expect(isConnectedToRemoteTreehouse(remote.next, 'peer-1')).toBe(true);
        expect(isConnectedToOwnTreehouse(remote.next)).toBe(false);

        const node = transitionConnection(remote.next, {
            type: 'connect-node',
            canisterId: 'aaaaa-aa',
            owned: true,
        });
        expect(node.switched).toBe(true);
        expect(isConnectedToNode(node.next, 'aaaaa-aa')).toBe(true);
        expect(node.next.nodeType).toBe(2);

        const other = transitionConnection(node.next, {
            type: 'connect-node',
            canisterId: 'bbbbb-bb',
            owned: false,
        });
        expect(other.switched).toBe(true);
        expect(isConnectedToNode(other.next, 'bbbbb-bb')).toBe(true);
        expect(other.next.nodeType).toBe(3);
    });

    it('returns to the registry on disconnect', () => {
        const connected = transitionConnection(idleConnection(), {
            type: 'connect-node',
            canisterId: 'aaaaa-aa',
            owned: false,
        }).next;
        const disconnected = transitionConnection(connected, { type: 'disconnect' });
        expect(disconnected.next).toEqual(idleConnection());
        expect(disconnected.switched).toBe(true);
        expect(snapshotFromSettings({ worldConnected: false, nodeType: 0 }).kind)
            .toBe(CONNECTION_KIND.REGISTRY);
        expect(snapshotFromSettings({
            worldConnected: true,
            nodeType: 1,
            remotePeerId: 'peer-9',
        }).peerId).toBe('peer-9');
    });
});
