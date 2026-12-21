import { showTab } from './tabs.js';
import { bindEnvironmentForm, TREEHOUSE_ENV_IDS } from './environmentControls.js';

export const TREEHOUSE_SETTINGS_TAB_ID = 'node-config-tab';

/** Open settings for the user's own TreeHouse. */
export function openTreehouseSettings() {
    showTab(TREEHOUSE_SETTINGS_TAB_ID);
}

export function initTreehouseSettings() {
    const button = document.getElementById('node-config-btn');
    if (button) {
        button.addEventListener('click', () => {
            openTreehouseSettings();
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
}
