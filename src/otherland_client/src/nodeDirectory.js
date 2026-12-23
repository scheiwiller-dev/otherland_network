import { deriveWorldStatus, worldStatusLabel } from './worldStatus.js';
import { nodeHeading, ownerLine } from './nodeListLabel.js';

export const NODE_TABLE_COLUMNS = ['Node', 'Owner', 'Cycles', 'Status', 'Connect'];

export function formatNodeCycles(cycles) {
    if (cycles === null || cycles === undefined) return 'N/A';
    const cyclesNum = Math.round(Number(cycles) / 1000000);
    return `${cyclesNum.toString().replace(/\B(?=(\d{3})+(?!\d))/g, "'")} M`;
}

export function nodeDirectoryStatus(node, { phase = null, reachable = true } = {}) {
    return deriveWorldStatus({
        kind: 'node',
        reachable: reachable && node?.cycles !== null,
        phase: phase || node?.phase || 'live',
    });
}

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
