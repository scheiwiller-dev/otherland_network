/** Equippable mobile portal gun state. Placement math lives in gunPlacement.js. */
import { canDeployMobilePortal } from './directory.js';

export function createPortalGunState() {
    return {
        equipped: false,
        destination: null,
    };
}

export function togglePortalGun(state, { canInteract = true } = {}) {
    if (!canDeployMobilePortal({ canInteract })) {
        return { ...state, equipped: false, blocked: true };
    }
    return { ...state, equipped: !state.equipped, blocked: false };
}

export function armPortalGun(state, destination) {
    if (!destination?.id) return state;
    return {
        ...state,
        equipped: true,
        destination: {
            id: destination.id,
            name: destination.name || destination.id,
        },
    };
}

export function portalGunHudLabel(state) {
    if (!state?.equipped) return '';
    const dest = state.destination?.name || 'Select Destination';
    return `${dest} · Left-click / Trigger to shoot · [P] Stow`;
}
