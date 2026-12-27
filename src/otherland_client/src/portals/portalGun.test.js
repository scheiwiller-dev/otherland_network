import { describe, expect, it } from 'vitest';
import { armPortalGun, createPortalGunState, portalGunHudLabel, togglePortalGun } from './portalGun.js';

describe('portal gun equip state', () => {
    it('toggles equip for users and blocks guests', () => {
        const start = createPortalGunState();
        const equipped = togglePortalGun(start, { canInteract: true });
        expect(equipped.equipped).toBe(true);
        expect(togglePortalGun(equipped, { canInteract: true }).equipped).toBe(false);
        const guest = togglePortalGun(start, { canInteract: false });
        expect(guest.equipped).toBe(false);
        expect(guest.blocked).toBe(true);
    });

    it('arms a destination and labels the equipped chip', () => {
        const armed = armPortalGun(createPortalGunState(), { id: 'node-1', name: 'Plaza' });
        expect(armed.equipped).toBe(true);
        expect(armed.destination.id).toBe('node-1');
        expect(portalGunHudLabel(armed)).toMatch(/Plaza/);
        expect(portalGunHudLabel(createPortalGunState())).toBe('');
    });
});
