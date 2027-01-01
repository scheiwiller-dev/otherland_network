import { showConfirmDialog, showNoticeDialog } from './dialogs.js';
import { nodeSettings } from '../runtime/nodeState.js';

async function confirmReset() {
    return showConfirmDialog({
        title: 'Reset World State',
        message: 'Reset lamps, doors, visibility, and custom variables back to the authored defaults? This cannot be undone.',
        confirmLabel: 'Reset',
        danger: true,
    });
}

/**
 * Reset world state from ui.
 * @param {object} options Fields: statusId.
 * @returns {Promise<void>}
 */
export async function resetWorldStateFromUi({ statusId } = {}) {
    const confirmed = await confirmReset();
    if (!confirmed) return false;
    const status = statusId ? document.getElementById(statusId) : null;
    try {
        const { resetPersistentWorldState } = await import('../interactions/worldStateRuntime.js');
        const result = await resetPersistentWorldState({
            nodeType: nodeSettings.nodeType,
            canBuild: nodeSettings.canBuild || nodeSettings.nodeType === 0,
            getActor: async () => {
                const { getUserNodeActor } = await import('../nodes/nodeManager.js');
                return getUserNodeActor();
            },
        });
        if (!result?.ok) {
            const message = result?.error || 'Could not reset world state.';
            if (status) status.textContent = message;
            await showNoticeDialog({ title: 'World state', message });
            return false;
        }
        if (status) status.textContent = 'World state reset.';
        return true;
    } catch (error) {
        const message = error?.message || 'Could not reset world state.';
        if (status) status.textContent = message;
        await showNoticeDialog({ title: 'World state', message });
        return false;
    }
}

function bindResetButton(id, statusId) {
    const button = typeof document === 'undefined' ? null : document.getElementById(id);
    if (!button || button.dataset.bound === '1') return;
    button.dataset.bound = '1';
    button.addEventListener('click', () => {
        resetWorldStateFromUi({ statusId }).catch(() => {});
    });
}

/**
 * Initialize world state controls.
 * @returns {void}
 */
export function initWorldStateControls() {
    bindResetButton('treehouse-reset-world-state', 'treehouse-world-state-status');
    bindResetButton('node-reset-world-state', 'node-world-state-status');
    bindResetButton('scene-editor-reset-world-state');
}
