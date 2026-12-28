/** Pure Registry ↔ TreeHouse ↔ Node connection transitions. */

export const CONNECTION_KIND = {
    REGISTRY: 'registry',
    TREEHOUSE: 'treehouse',
    NODE: 'node',
};

export function idleConnection() {
    return {
        kind: CONNECTION_KIND.REGISTRY,
        worldConnected: false,
        nodeType: 0,
        nodeId: null,
        peerId: null,
        canisterId: null,
    };
}

export function connectOwnTreehouse() {
    return {
        kind: CONNECTION_KIND.TREEHOUSE,
        worldConnected: true,
        nodeType: 0,
        nodeId: 'TreeHouse',
        peerId: null,
        canisterId: null,
    };
}

export function connectRemoteTreehouse(peerId) {
    const id = String(peerId || '').trim();
    return {
        kind: CONNECTION_KIND.TREEHOUSE,
        worldConnected: true,
        nodeType: 1,
        nodeId: 'TreeHouse',
        peerId: id || null,
        canisterId: null,
    };
}

export function connectNetworkNode({ canisterId, owned = false } = {}) {
    const id = String(canisterId || '').trim();
    return {
        kind: CONNECTION_KIND.NODE,
        worldConnected: true,
        nodeType: owned ? 2 : 3,
        nodeId: id || null,
        peerId: null,
        canisterId: id || null,
    };
}

export function disconnectWorld() {
    return idleConnection();
}

export function snapshotFromSettings(settings = {}) {
    if (!settings.worldConnected) return idleConnection();
    const type = settings.nodeType;
    if (type === 0) return connectOwnTreehouse();
    if (type === 1) return connectRemoteTreehouse(settings.remotePeerId || settings.peerId);
    if (type === 2 || type === 3) {
        return connectNetworkNode({ canisterId: settings.nodeId, owned: type === 2 });
    }
    return idleConnection();
}

export function isConnectedToOwnTreehouse(state) {
    return Boolean(state?.worldConnected && state.nodeType === 0);
}

export function isConnectedToRemoteTreehouse(state, peerId) {
    if (!state?.worldConnected || state.nodeType !== 1) return false;
    if (!peerId) return true;
    return String(state.peerId || '') === String(peerId);
}

export function isConnectedToNode(state, canisterId) {
    if (!state?.worldConnected || (state.nodeType !== 2 && state.nodeType !== 3)) return false;
    if (!canisterId) return true;
    return String(state.nodeId || state.canisterId || '') === String(canisterId);
}

export function connectButtonLabel(connected) {
    return connected ? 'Disconnect' : 'Connect';
}

/**
 * Apply a connect request. Switching worlds always disconnects the previous one first.
 */
export function transitionConnection(current, action = {}) {
    const from = current?.worldConnected ? current : idleConnection();
    if (action.type === 'disconnect') {
        return { previous: from, next: disconnectWorld(), switched: from.worldConnected };
    }
    let next = idleConnection();
    if (action.type === 'connect-own-treehouse') next = connectOwnTreehouse();
    else if (action.type === 'connect-remote-treehouse') next = connectRemoteTreehouse(action.peerId);
    else if (action.type === 'connect-node') next = connectNetworkNode(action);
    const switched = Boolean(from.worldConnected) && (
        from.kind !== next.kind
        || from.nodeType !== next.nodeType
        || from.nodeId !== next.nodeId
        || from.peerId !== next.peerId
    );
    return { previous: from, next, switched };
}
