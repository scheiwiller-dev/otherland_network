/** Friend current-world labels, shown only when the viewer may see that world. */

export function candidWorldKind(kind) {
    if (!kind) return '';
    if (typeof kind === 'string') return kind;
    if (typeof kind === 'object') {
        if ('treehouse' in kind) return 'treehouse';
        if ('node' in kind) return 'node';
        if ('menu' in kind) return 'menu';
    }
    return '';
}

export function optionalPrincipalText(value) {
    if (!value) return '';
    if (Array.isArray(value)) return value.length ? optionalPrincipalText(value[0]) : '';
    if (typeof value.toText === 'function') return value.toText();
    return String(value);
}

export function normalizePresenceWorld(world) {
    if (!world) return null;
    const source = Array.isArray(world) ? world[0] : world;
    if (!source || typeof source !== 'object') return null;
    const kind = candidWorldKind(source.kind);
    if (!kind || kind === 'menu') return null;
    return {
        kind,
        nodeId: optionalPrincipalText(source.nodeId),
        owner: optionalPrincipalText(source.owner),
        title: String(source.title || '').trim(),
    };
}

export function friendWorldLabel(world, { accessibleNodeIds = [], accessibleOwners = [] } = {}) {
    const current = normalizePresenceWorld(world);
    if (!current) return '';
    if (current.kind === 'treehouse') return current.title || 'TreeHouse';
    if (current.kind !== 'node') return '';
    const nodeAllowed = current.nodeId && accessibleNodeIds.includes(current.nodeId);
    const ownerAllowed = current.owner && accessibleOwners.includes(current.owner);
    if (!nodeAllowed && !ownerAllowed) return '';
    return current.title || current.nodeId || '';
}

export function presenceWorldFromConnection({
    worldConnected = false,
    nodeType = 0,
    nodeId = '',
    owner = '',
    title = '',
} = {}) {
    if (!worldConnected) {
        return { kind: { menu: null }, nodeId: [], owner: [], title: '' };
    }
    if (nodeType === 0 || nodeType === 1) {
        return {
            kind: { treehouse: null },
            nodeId: [],
            owner: owner ? [owner] : [],
            title: title || 'TreeHouse',
        };
    }
    return {
        kind: { node: null },
        nodeId: nodeId ? [nodeId] : [],
        owner: owner ? [owner] : [],
        title: title || '',
    };
}
