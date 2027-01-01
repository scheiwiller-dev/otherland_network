import { getAccessibleCanisters, getAdministratorActor, invalidateAccessibleCanistersCache, nodeSettings, requestNewCanister } from '../nodes/nodeManager.js';
import { getIdentity } from '../identity/user.js';
import { ADMINISTRATOR_CALL_TIMEOUT_MS, ADMINISTRATOR_UNREACHABLE } from '../network/network.js';
import { reportAdministratorUnavailable } from '../network/networkStatus.js';
import { loadAdminClaimStatus } from './adminClaim.js';
import { initAdminClaimDialog, promptAdminClaim, refreshAdminClaimEntry } from './adminClaimDialog.js';
import { refreshAdminAccess } from './adminPanel.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('ui/adminWasm');

/**
 * Ask the logged-in principal to claim admin while Administrator is still unclaimed.
 * The Internet Identity window leaves this tab in the background, and Chrome
 * drops `window.prompt` there without showing it, so the claim uses an in-app dialog.
 * A timeout is unreachable, not "an admin already exists".
 */
export async function claimAdminIfNeeded() {
    const identity = getIdentity();
    if (!identity || identity.getPrincipal().isAnonymous()) return false;

    const status = await loadAdminClaimStatus(
        () => getAdministratorActor(),
        ADMINISTRATOR_CALL_TIMEOUT_MS,
    );
    if (!status.reachable) {
        reportAdministratorUnavailable(new Error(ADMINISTRATOR_UNREACHABLE));
    }
    if (status.reachable && status.configured) {
        await refreshAdminClaimEntry();
        await refreshAdminAccess();
        return true;
    }

    const claimed = await promptAdminClaim({
        principal: identity.getPrincipal().toText(),
        status,
    });
    await refreshAdminClaimEntry();
    await refreshAdminAccess();
    return claimed;
}

/**
 * WASM upload for admins. Password gate removed — canister enforces admin access.
 * Ignores #wasm-pw if present in the DOM.
 */
function setWasmStatus(message) {
    const status = document.getElementById('wasm-admin-status');
    if (status) status.textContent = message;
}

function setAdminNodeStatus(message) {
    const status = document.getElementById('admin-node-status');
    if (status) status.textContent = message;
}

const NO_NODE_MESSAGE = 'This account does not have a node canister yet. Upload user_node.wasm to Administrator, then click Create my node. Upgrade my node only works after that node exists.';

/** Show whether the signed-in admin already has a user-node canister. */
export async function refreshAdminNodeStatus() {
    const createBtn = document.getElementById('create-node-admin-btn');
    const upgradeBtn = document.getElementById('upgrade-node-btn');
    try {
        await getAccessibleCanisters();
        const ownId = nodeSettings.userOwnedNodes && nodeSettings.userOwnedNodes[0];
        if (ownId) {
            setAdminNodeStatus(`Your node canister: ${ownId}`);
            if (createBtn) createBtn.disabled = true;
            if (upgradeBtn) upgradeBtn.disabled = false;
            return ownId;
        }
        setAdminNodeStatus('No node canister for this account yet. Create my node after uploading WASM.');
        if (createBtn) createBtn.disabled = false;
        if (upgradeBtn) upgradeBtn.disabled = false;
        return null;
    } catch (error) {
        log.error('Failed to read user node status:', error);
        setAdminNodeStatus('Could not check whether this account has a node canister.');
        return null;
    }
}

/**
 * Describe upgrade error.
 * @param {string} message
 * @returns {string}
 */
export function describeUpgradeError(message) {
    if (message === 'No canister found for this user.') return NO_NODE_MESSAGE;
    if (message === 'WASM module not available.') {
        return 'Upload user_node.wasm to Administrator before creating or upgrading a node.';
    }
    return message;
}

/**
 * Initialize admin wasm.
 * @returns {*}
 * Side effect: Calls a canister actor.
 * Side effect: Touches the DOM.
 */
export function initAdminWasm() {
    initAdminClaimDialog();

    const createBtn = document.getElementById('create-node-admin-btn');
    if (createBtn) {
        createBtn.addEventListener('click', async () => {
            try {
                const existing = await refreshAdminNodeStatus();
                if (existing) {
                    setWasmStatus('This account already has a node. Use Upgrade my node to install a newly uploaded module.');
                    return;
                }
                setWasmStatus('Creating your node…');
                const created = await requestNewCanister();
                invalidateAccessibleCanistersCache();
                await refreshAdminNodeStatus();
                if (created) {
                    setWasmStatus(`Node created: ${created.toText ? created.toText() : created}`);
                } else {
                    const requestError = document.getElementById('node-request-error');
                    setWasmStatus(requestError && requestError.textContent
                        ? requestError.textContent
                        : 'Could not create a node. Upload user_node.wasm first, then try again.');
                }
            } catch (error) {
                log.error('Node creation failed:', error);
                setWasmStatus(error && error.message ? error.message : 'Could not create a node.');
            }
        });
    }

    const upgradeBtn = document.getElementById('upgrade-node-btn');
    if (upgradeBtn) {
        upgradeBtn.addEventListener('click', async () => {
            try {
                const ownId = await refreshAdminNodeStatus();
                if (!ownId) {
                    setWasmStatus(NO_NODE_MESSAGE);
                    return;
                }
                const actor = await getAdministratorActor();
                const result = await actor.upgradeCanister();
                if (result && 'err' in result) {
                    setWasmStatus(describeUpgradeError(result.err));
                    await refreshAdminNodeStatus();
                    return;
                }
                setWasmStatus('Node upgraded.');
            } catch (error) {
                log.error('Node upgrade failed:', error);
                setWasmStatus('Node upgrade failed.');
            }
        });
    }

    const wasmFile = document.getElementById('wasm-file-input');
    if (!wasmFile) return;

    wasmFile.addEventListener('change', async () => {
        const file = wasmFile.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async () => {
            const wasmArrayBuffer = reader.result;
            const wasmBlob = new Uint8Array(wasmArrayBuffer);

            try {
                const claimed = await claimAdminIfNeeded();
                if (!claimed) {
                    setWasmStatus('Admin claim was not completed.');
                    return;
                }
                const actor = await getAdministratorActor();
                const result = await actor.uploadWasmModule(wasmBlob);
                if (result && 'err' in result) {
                    setWasmStatus(result.err);
                    return;
                }
                setWasmStatus('WASM module uploaded to Administrator. Create my node if this account has none, or Upgrade my node to install it.');
                await refreshAdminNodeStatus();
            } catch (error) {
                log.error('Error uploading WASM module:', error);
                setWasmStatus('WASM upload failed.');
            }
        };
        reader.readAsArrayBuffer(file);
    });
}
