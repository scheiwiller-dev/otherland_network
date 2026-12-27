import { describe, expect, it } from 'vitest';
import { normalizePortalDefinition } from '../runtime/portals.js';
import {
    applyCrossNodeLink,
    applySameWorldLink,
    exitPortalSpawnPose,
    findHostedPortal,
    otherWorldPortals,
    portalOptionLabel,
    removeHostedPortals,
    removePortalDefinitions,
    resolveExitPortal,
} from './linking.js';

function portal(overrides = {}) {
    return normalizePortalDefinition({
        mode: 'door',
        destinationLabel: 'Door',
        ...overrides,
    });
}

describe('portal linking, removal, and exit spawn', () => {
    it('lists other world portals with a readable label and short id', () => {
        const a = portal({ id: 'door-aaaaaaaa-1111', destinationLabel: 'Lobby' });
        const b = portal({ id: 'door-bbbbbbbb-2222', destinationLabel: 'Garden' });
        expect(otherWorldPortals([a, b], a.id).map((item) => item.id)).toEqual([b.id]);
        expect(portalOptionLabel(b)).toBe('Garden · bbbbbbbb');
    });

    it('creates a clean two-way same-world link and unlinks previous partners', () => {
        const a = portal({ id: 'a', linkedPortalId: 'c' });
        const b = portal({ id: 'b' });
        const c = portal({ id: 'c', linkedPortalId: 'a' });
        const linked = applySameWorldLink([a, b, c], 'a', 'b');
        const byId = Object.fromEntries(linked.map((item) => [item.id, item]));
        expect(byId.a.linkedPortalId).toBe('b');
        expect(byId.b.linkedPortalId).toBe('a');
        expect(byId.c.linkedPortalId).toBe(null);
        expect(byId.a.targetNodeId).toBe(null);

        const cleared = applySameWorldLink(linked, 'a', null);
        const clearedById = Object.fromEntries(cleared.map((item) => [item.id, item]));
        expect(clearedById.a.linkedPortalId).toBe(null);
        expect(clearedById.b.linkedPortalId).toBe(null);
    });

    it('does not link a portal to itself', () => {
        const a = portal({ id: 'solo' });
        const next = applySameWorldLink([a], 'solo', 'solo');
        expect(next[0].linkedPortalId).toBe(null);
    });

    it('removes a portal, unlinks its partner, and cleans hosted portals with the object', () => {
        const host = portal({ id: 'host-door', hostKhetId: 'khet-door', linkedPortalId: 'pair' });
        const pair = portal({ id: 'pair', linkedPortalId: 'host-door' });
        const other = portal({ id: 'other' });
        expect(findHostedPortal([host, pair, other], 'khet-door')?.id).toBe('host-door');

        const removed = removePortalDefinitions([host, pair, other], 'host-door');
        expect(removed.map((item) => item.id).sort()).toEqual(['other', 'pair']);
        expect(removed.find((item) => item.id === 'pair').linkedPortalId).toBe(null);

        const afterHostDelete = removeHostedPortals([host, pair, other], 'khet-door');
        expect(afterHostDelete.map((item) => item.id).sort()).toEqual(['other', 'pair']);
        expect(afterHostDelete.find((item) => item.id === 'pair').linkedPortalId).toBe(null);
    });

    it('persists cross-node targetPortalId and resolves or falls back for exit spawn', () => {
        const src = portal({ id: 'src', targetNodeId: 'aaaaa-aa', destinationLabel: 'Plaza' });
        const linked = applyCrossNodeLink([src], 'src', {
            targetNodeId: 'aaaaa-aa',
            targetPortalId: 'exit-1',
        });
        expect(linked[0].targetPortalId).toBe('exit-1');
        expect(linked[0].linkedPortalId).toBe(null);

        const exit = portal({
            id: 'exit-1',
            position: [4, 1.2, -2],
            rotation: [0, 0, 0],
            destinationLabel: 'Arrival',
        });
        expect(resolveExitPortal([exit], 'exit-1')?.id).toBe('exit-1');
        expect(resolveExitPortal([exit], 'missing')).toBe(null);
        expect(resolveExitPortal([exit], null)).toBe(null);

        const spawn = exitPortalSpawnPose(exit, { playerY: 0.9, standOff: 1.15 });
        expect(spawn.portalId).toBe('exit-1');
        expect(spawn.position.x).toBeCloseTo(4);
        expect(spawn.position.y).toBeCloseTo(0.9);
        expect(spawn.position.z).toBeCloseTo(-2 + 1.15);
        expect(spawn.quaternion.w).toBeGreaterThan(0.9);
    });
});
