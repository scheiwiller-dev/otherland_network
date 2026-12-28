/** Legacy interaction trigger that forwards to the runtime interaction points. */

import { nodeSettings } from '../runtime/nodeState.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('interaction');

/** Legacy whitelist is empty: objects start with zero interaction points. */
export const preApprovedFunctions = {};

export async function triggerInteraction(point, object) {
    const hintEl = typeof document === 'undefined' ? null : document.getElementById('interactionHint');
    if (hintEl) hintEl.style.display = 'none';

    if (nodeSettings.canInteract === false) {
        if (hintEl) {
            hintEl.textContent = 'Guests can look around, but cannot use world interactions.';
            hintEl.style.display = 'block';
        }
        return false;
    }

    try {
        const { interactionRuntime } = await import('../runtime/interactions.js');
        if (point?.id) return interactionRuntime.trigger(point, { source: 'legacy' });
        if (object?.userData?.khetId) {
            const nearest = interactionRuntime.nearestUsePoint();
            if (nearest?.point) return interactionRuntime.trigger(nearest.point, { source: 'legacy' });
        }
        log.debug('No interaction point available for trigger');
        return false;
    } catch (error) {
        log.error('Error executing interaction action:', error);
        if (hintEl) {
            hintEl.textContent = 'Error executing action';
            hintEl.style.display = 'block';
        }
        return false;
    }
}
