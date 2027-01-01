import { describe, expect, it } from 'vitest';
import { NODE_TABLE_COLUMNS, nodeDirectoryRow } from './nodeDirectory.js';

describe('node directory rows', () => {
    it('keeps Status and Cycles under the matching headers', () => {
        expect(NODE_TABLE_COLUMNS).toEqual(['Node', 'Owner', 'Cycles', 'Status', 'Connect']);
        const row = nodeDirectoryRow({
            canisterId: 'aaaaa-aa',
            title: 'Otherland E2E Plaza',
            owner: 'owner-1',
            username: 'plaza',
            isPublic: true,
            cycles: 686854000000n,
        }, { phase: 'editing' });
        expect(Object.keys(row)).toEqual(['node', 'owner', 'cycles', 'status', 'statusKey']);
        expect(row.node).toBe('Otherland E2E Plaza');
        expect(row.cycles).toBe("686'854 M");
        expect(row.status).toBe('Maintenance');
    });

    it('does not mark every node Online when maintenance is known', () => {
        const live = nodeDirectoryRow({
            canisterId: 'bbbbb-bb',
            owner: 'owner-1',
            isPublic: true,
            cycles: 1_000_000n,
        }, { phase: 'live' });
        const maintenance = nodeDirectoryRow({
            canisterId: 'bbbbb-bb',
            owner: 'owner-1',
            isPublic: true,
            cycles: 1_000_000n,
        }, { phase: 'ejecting' });
        expect(live.status).toBe('Online');
        expect(maintenance.status).toBe('Maintenance');
    });

    it('shows Maintenance for a visitor row once the queried lifecycle is editing', () => {
        const visitorRow = nodeDirectoryRow({
            canisterId: 'ccccc-cc',
            title: 'Otherland E2E Plaza',
            owner: 'owner-1',
            isPublic: true,
            cycles: 2_000_000n,
        }, { phase: 'editing' });
        expect(visitorRow.status).toBe('Maintenance');
        expect(visitorRow.node).toBe('Otherland E2E Plaza');
    });

    it('shows an em dash when Administrator omits cycles for a non-owned node', () => {
        const hidden = nodeDirectoryRow({
            canisterId: 'ddddd-dd',
            owner: 'someone-else',
            isPublic: true,
            cycles: null,
        });
        const candidNone = nodeDirectoryRow({
            canisterId: 'eeeee-ee',
            owner: 'someone-else',
            isPublic: true,
            cycles: [],
        });
        expect(hidden.cycles).toBe('—');
        expect(candidNone.cycles).toBe('—');
        expect(hidden.cycles).not.toBe('0 M');
    });
});
