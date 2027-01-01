import { showTab } from './tabs.js';
import { bindEnvironmentForm, TREEHOUSE_ENV_IDS } from './environmentControls.js';
import { bindAvatarPolicyForm, refreshAvatarPolicyForm } from './avatarPolicyForm.js';

export const TREEHOUSE_SETTINGS_TAB_ID = 'node-config-tab';

/** Open settings for the user's own TreeHouse. */
export function openTreehouseSettings() {
    showTab(TREEHOUSE_SETTINGS_TAB_ID);
}

/**
 * Initialize treehouse settings.
 * @returns {void}
 * Side effect: Touches the DOM.
 */
export function initTreehouseSettings() {
    const button = document.getElementById('node-config-btn');
    if (button) {
        button.addEventListener('click', () => {
            openTreehouseSettings();
            refreshAvatarPolicyForm({
                mode: 'treehouse-avatar-mode',
                viewer: 'treehouse-allow-viewer',
                save: 'treehouse-avatar-policy-save',
            }).catch(() => {});
            import('./standardAvatarsPanel.js').then(({ initStandardAvatarsPanel }) => initStandardAvatarsPanel()).catch(() => {});
        });
    }

    const form = bindEnvironmentForm(TREEHOUSE_ENV_IDS, {
        live: true,
        onSave: () => {
            const status = document.getElementById('treehouse-environment-status');
            if (status) status.textContent = 'Environment saved.';
        },
    });
    const saveBtn = document.getElementById('treehouse-environment-save');
    if (saveBtn && saveBtn.dataset.bound !== '1') {
        saveBtn.dataset.bound = '1';
        saveBtn.addEventListener('click', () => form.apply());
    }

    bindAvatarPolicyForm({
        mode: 'treehouse-avatar-mode',
        viewer: 'treehouse-allow-viewer',
        save: 'treehouse-avatar-policy-save',
    }, { statusId: 'treehouse-avatar-policy-status' }).catch(() => {});
}
