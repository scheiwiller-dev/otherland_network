/** Network Nodes table rows: heading, owner, cycles, and world status. */

import { deriveWorldStatus, worldStatusLabel } from '../../world/worldStatus.js';
import { nodeHeading, ownerLine } from '../nodeListLabel.js';

export const NODE_TABLE_COLUMNS = ['Node', 'Owner', 'Cycles', 'Status', 'Connect'];

function optionalCycles(cycles) {
    if (Array.isArray(cycles)) return cycles.length ? cycles[0] : null;
    if (cycles === null || cycles === undefined || cycles === '') return null;
    return cycles;
}

/**
 * Format node cycles.
 * @param {Array} cycles
 * @returns {string}
 */
export function formatNodeCycles(cycles) {
    const value = optionalCycles(cycles);
    if (value === null || value === undefined) return '—';
    const cyclesNum = Math.round(Number(value) / 1000000);
    return `${cyclesNum.toString().replace(/\B(?=(\d{3})+(?!\d))/g, "'")} M`;
}

/**
 * Node directory status.
 * @param {*} node
 * @param {object} options Fields: phase, reachable.
 * @returns {void}
 */
export function nodeDirectoryStatus(node, { phase = null, reachable = true } = {}) {
    return deriveWorldStatus({
        kind: 'node',
        reachable,
        phase: phase || node?.phase || 'live',
    });
}

/**
 * Node directory row.
 * @param {*} node
 * @param {object} options
 * @returns {void}
 */
export function nodeDirectoryRow(node, options = {}) {
    const status = nodeDirectoryStatus(node, options);
    return {
        node: nodeHeading(node),
        owner: ownerLine(node),
        cycles: formatNodeCycles(node?.cycles ?? null),
        status: worldStatusLabel(status),
        statusKey: status,
    };
}
