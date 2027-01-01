/** Apply a saved node title to local settings, the directory cache, and the top bar label. */
export function applySavedNodeTitle(nodeSettings, title) {
    const next = String(title || '').trim();
    if (!nodeSettings) return '';
    nodeSettings.nodeTitle = next;
    const id = nodeSettings.nodeId;
    if (Array.isArray(nodeSettings.availableNodes) && id) {
        nodeSettings.availableNodes = nodeSettings.availableNodes.map((node) => (
            node?.canisterId === id ? { ...node, title: next } : node
        ));
    }
    return next;
}
