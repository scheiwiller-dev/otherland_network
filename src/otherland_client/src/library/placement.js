/** Which world a Library entry can be placed into. Node types match nodeSettings. */

export function placementTarget(nodeType, { canBuild = false } = {}) {
    if (nodeType === 0) return 'treehouse';
    if (nodeType === 2) return 'node';
    if (nodeType === 3 && canBuild) return 'node';
    return null;
}

export function placementActionLabel(nodeType, options) {
    const target = placementTarget(nodeType, options);
    if (target === 'treehouse') return 'Place in TreeHouse';
    if (target === 'node') return 'Place in this node';
    return 'Place';
}

export function placementUnavailableMessage(nodeType, options) {
    if (placementTarget(nodeType, options)) return '';
    return 'Open your TreeHouse or a node you can edit before placing a Library resource.';
}
