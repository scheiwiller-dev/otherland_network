import { describe, expect, it, vi } from 'vitest';

vi.mock('../khet/controller.js', () => ({
    khetController: { khets: {} },
}));
vi.mock('../library/store.js', () => ({
    listLibraryEntries: vi.fn(async () => []),
}));

import { friendlyKhetLabel, friendlyLightLabel, friendlyPortalLabel } from './outliner.js';

describe('scene outliner labels', () => {
    it('shows starter, light, and portal names instead of UUIDs', () => {
        expect(friendlyKhetLabel({
            khetId: '11111111-1111-4111-8111-111111111111',
            name: 'Floor Tile',
        })).toBe('Floor Tile');
        expect(friendlyKhetLabel({
            khetId: '11111111-1111-4111-8111-111111111111',
            khetType: 'SceneObject',
        })).toBe('Scene Object');
        expect(friendlyKhetLabel({
            khetId: '11111111-1111-4111-8111-111111111111',
            label: 'Reading Chair',
            khetType: 'SceneObject',
        })).toBe('Reading Chair');
        expect(friendlyKhetLabel({
            khetId: 'k-sofa',
            starterId: 'furniture-sofa',
            khetType: 'SceneObject',
        })).toBe('Sofa');
        expect(friendlyLightLabel({ fixture: 'warm-lamp', lightId: 'lamp-1' })).toBe('Warm Lamp');
        expect(friendlyLightLabel({ fixture: 'wall-sconce', lightId: 'sconce-1' })).toBe('Wall Sconce');
        expect(friendlyPortalLabel({ mode: 'door', id: 'portal-1' })).toBe('Doorway');
    });
});
