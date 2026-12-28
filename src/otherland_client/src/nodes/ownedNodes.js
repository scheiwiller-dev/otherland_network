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

/** Keep cycle balances only on nodes owned by the signed-in principal. */
export function applyOwnNodeCycles(nodes = [], principal = '', cycles = null) {
    const owner = String(principal || '');
    return (Array.isArray(nodes) ? nodes : []).map((node) => {
        if (!node) return node;
        if (owner && node.owner === owner) return { ...node, cycles };
        return { ...node, cycles: null };
    });
}
