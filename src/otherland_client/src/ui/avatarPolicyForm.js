/** Avatar policy controls shared by TreeHouse Settings and Node Settings. */

import { normalizeAvatarPolicy } from '../avatars/policy.js';
import { persistWorldAvatarPolicy, loadWorldAvatarConfig } from '../avatars/persist.js';
import { nodeSettings } from '../runtime/nodeState.js';
import { avatarSession } from '../avatars/session.js';

/**
 * Read avatar policy form.
 * @param {Array} ids
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function readAvatarPolicyForm(ids) {
    const mode = document.getElementById(ids.mode);
    const viewer = document.getElementById(ids.viewer);
    return normalizeAvatarPolicy({
        mode: mode?.value,
        allowViewerOnly: viewer ? viewer.checked : true,
    });
}

/**
 * Write avatar policy form.
 * @param {Array} ids
 * @param {number} policy
 * @returns {void}
 * Side effect: Touches the DOM.
 */
export function writeAvatarPolicyForm(ids, policy) {
    const next = normalizeAvatarPolicy(policy);
    const mode = document.getElementById(ids.mode);
    const viewer = document.getElementById(ids.viewer);
    if (mode) mode.value = next.mode;
    if (viewer) viewer.checked = next.allowViewerOnly;
}

/**
 * Refresh avatar policy form.
 * @param {Array} ids
 * @returns {Promise<*>}
 * Side effect: Calls a canister actor.
 */
export async function refreshAvatarPolicyForm(ids) {
    const config = await loadWorldAvatarConfig({
        nodeType: nodeSettings.nodeType,
        getActor: async () => {
            const { getUserNodeActor } = await import('../nodes/nodeManager.js');
            return getUserNodeActor();
        },
    });
    writeAvatarPolicyForm(ids, config.policy);
    avatarSession.setWorldConfig({ policy: config.policy, standardAvatars: config.standardAvatars });
    return config;
}

/**
 * Bind avatar policy form.
 * @param {Array} ids
 * @param {object} options Fields: statusId.
 * @returns {Promise<void>}
 */
export async function bindAvatarPolicyForm(ids, { statusId } = {}) {
    const saveBtn = document.getElementById(ids.save);
    if (!saveBtn) return;
    await refreshAvatarPolicyForm(ids);
    if (saveBtn.dataset.bound === '1') return;
    saveBtn.dataset.bound = '1';
    saveBtn.addEventListener('click', async () => {
        const policy = readAvatarPolicyForm(ids);
        const result = await persistWorldAvatarPolicy(policy, {
            nodeType: nodeSettings.nodeType,
            canBuild: nodeSettings.canBuild || nodeSettings.nodeType === 0 || nodeSettings.nodeType === 2 || nodeSettings.canManageWorld,
            getActor: async () => {
                const { getUserNodeActor } = await import('../nodes/nodeManager.js');
                return getUserNodeActor();
            },
        });
        const status = statusId ? document.getElementById(statusId) : null;
        if (status) status.textContent = result.ok ? 'Avatar policy saved.' : (result.error || 'Could not save avatar policy.');
        if (result.ok) avatarSession.setWorldConfig({ policy: result.policy, standardAvatars: avatarSession.standardAvatars });
    });
}
