/** Online / Maintenance / Offline badges for TreeHouses and user nodes. */

export const WORLD_STATUS = {
    ONLINE: 'online',
    MAINTENANCE: 'maintenance',
    OFFLINE: 'offline',
};

/**
 * World status label.
 * @param {*} status
 * @returns {string}
 */
export function worldStatusLabel(status) {
    if (status === WORLD_STATUS.MAINTENANCE) return 'Maintenance';
    if (status === WORLD_STATUS.OFFLINE) return 'Offline';
    return 'Online';
}

/**
 * Derive a display status from already-known local state.
 * Does not call canisters.
 */
/** Home TreeHouse badge ignores the active user-node lifecycle. */
export function treehouseBadgeStatus({ treehousePhase = 'live', nodePhase = 'live', viewingNode = false } = {}) {
    return deriveWorldStatus({
        kind: 'treehouse',
        hostingOpen: true,
        reachable: true,
        phase: viewingNode ? treehousePhase : (treehousePhase || nodePhase),
    });
}

/**
 * Derive world status.
 * @param {object} options Fields: kind, hostingOpen, reachable, phase.
 * @returns {void}
 */
export function deriveWorldStatus({
    kind = 'treehouse',
    hostingOpen = false,
    reachable = true,
    phase = 'live',
} = {}) {
    if (!reachable) return WORLD_STATUS.OFFLINE;
    if (phase === 'editing' || phase === 'ejecting') return WORLD_STATUS.MAINTENANCE;
    if (kind === 'treehouse' && !hostingOpen) return WORLD_STATUS.OFFLINE;
    return WORLD_STATUS.ONLINE;
}

/**
 * Status badge html.
 * @param {*} status
 * @returns {*}
 */
export function statusBadgeHtml(status) {
    const key = status === WORLD_STATUS.MAINTENANCE || status === WORLD_STATUS.OFFLINE
        ? status
        : WORLD_STATUS.ONLINE;
    return `<span class="world-status-badge is-${key}">${worldStatusLabel(key)}</span>`;
}

/**
 * Apply status badge.
 * @param {*} element
 * @param {*} status
 * @returns {*}
 */
export function applyStatusBadge(element, status) {
    if (!element) return;
    const key = status === WORLD_STATUS.MAINTENANCE || status === WORLD_STATUS.OFFLINE
        ? status
        : WORLD_STATUS.ONLINE;
    element.className = `world-status-badge is-${key}`;
    element.textContent = worldStatusLabel(key);
}
