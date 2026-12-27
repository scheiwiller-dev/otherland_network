import { describe, expect, it } from 'vitest';
import {
    friendWorldLabel,
    normalizePresenceWorld,
    presenceWorldFromConnection,
} from './friendWorld.js';

describe('friend current world', () => {
    it('shows a public or allowed node title and hides private worlds', () => {
        const world = { kind: { node: null }, nodeId: ['aaaaa-aa'], owner: ['owner-1'], title: 'Dock' };
        expect(friendWorldLabel(world, { accessibleNodeIds: ['aaaaa-aa'] })).toBe('Dock');
        expect(friendWorldLabel(world, { accessibleOwners: ['owner-1'] })).toBe('Dock');
        expect(friendWorldLabel(world, { accessibleNodeIds: [], accessibleOwners: [] })).toBe('');
    });

    it('shows TreeHouse presence and omits menu or missing worlds', () => {
        expect(friendWorldLabel({ kind: { treehouse: null }, title: 'TreeHouse' })).toBe('TreeHouse');
        expect(normalizePresenceWorld({ kind: { menu: null } })).toBeNull();
        expect(friendWorldLabel(null)).toBe('');
    });

    it('builds a presence payload from the current connection', () => {
        expect(presenceWorldFromConnection({ worldConnected: false }).kind).toEqual({ menu: null });
        expect(presenceWorldFromConnection({
            worldConnected: true,
            nodeType: 2,
            nodeId: 'aaaaa-aa',
            owner: 'owner-1',
            title: 'Dock',
        }).title).toBe('Dock');
    });
});
