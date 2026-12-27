/** Canisters this principal actually owns. Cycles visibility is not ownership. */
export function ownedCanisterIds(nodes = [], principal = '') {
    const owner = String(principal || '');
    if (!owner) return [];
    return (Array.isArray(nodes) ? nodes : [])
        .filter((node) => node && node.owner === owner && node.canisterId)
        .map((node) => node.canisterId);
}

export function ownNodeId(ownedIds = []) {
    const id = Array.isArray(ownedIds) ? ownedIds[0] : null;
    return id || null;
}
