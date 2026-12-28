import { describe, expect, it } from 'vitest';
import { WORLD_STATUS, deriveWorldStatus, treehouseBadgeStatus, worldStatusLabel } from './worldStatus.js';

describe('world status', () => {
    it('marks a live open TreeHouse online and a closed host offline', () => {
        expect(deriveWorldStatus({ kind: 'treehouse', hostingOpen: true, phase: 'live' })).toBe(WORLD_STATUS.ONLINE);
        expect(deriveWorldStatus({ kind: 'treehouse', hostingOpen: false, phase: 'live' })).toBe(WORLD_STATUS.OFFLINE);
    });

    it('marks editing or ejecting worlds as maintenance', () => {
        expect(deriveWorldStatus({ kind: 'node', reachable: true, phase: 'editing' })).toBe(WORLD_STATUS.MAINTENANCE);
        expect(deriveWorldStatus({ kind: 'node', reachable: true, phase: 'ejecting' })).toBe(WORLD_STATUS.MAINTENANCE);
        expect(worldStatusLabel(WORLD_STATUS.MAINTENANCE)).toBe('Maintenance');
    });

    it('marks unreachable nodes offline', () => {
        expect(deriveWorldStatus({ kind: 'node', reachable: false, phase: 'live' })).toBe(WORLD_STATUS.OFFLINE);
    });

    it('keeps the Home TreeHouse badge independent of user-node maintenance', () => {
        expect(treehouseBadgeStatus({
            treehousePhase: 'live',
            nodePhase: 'editing',
            viewingNode: true,
        })).toBe(WORLD_STATUS.ONLINE);
        expect(deriveWorldStatus({
            kind: 'treehouse',
            hostingOpen: true,
            phase: 'live',
        })).toBe(WORLD_STATUS.ONLINE);
        expect(worldStatusLabel(WORLD_STATUS.OFFLINE)).toBe('Offline');
    });
});
