import { Principal } from '@icp-sdk/core/principal';
import { getAdministratorActor } from '../nodes/nodeManager.js';
import { getIdentity } from '../identity/user.js';
import { lookupPersonLabel, renderPerson } from '../identity/principalLabel.js';
import { showConfirmDialog, showNoticeDialog } from './dialogs.js';
import {
    blockConfirmMessage,
    formatNodeStatus,
    parseCycleAmount,
    parsePrincipalInput,
    registeredUserRows,
    setAdminConfirmMessage,
    topUpConfirmMessage,
} from '../nodes/directory/adminDirectory.js';
import { AUDIT_PAGE_SIZE, auditLogRows } from '../nodes/auditLog.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('ui/adminPanel');

function formatCycles(value) {
    const cycles = BigInt(value);
    const trillion = 1_000_000_000_000n;
    const whole = cycles / trillion;
    const fraction = (cycles % trillion) / 1_000_000_000n;
    return `${whole.toString()}.${fraction.toString().padStart(3, '0')} T`;
}

function setAdminActionStatus(message) {
    const status = document.getElementById('admin-action-status');
    if (status) status.textContent = message || '';
}

/** Show the Admin sidebar entry only for the Administrator admin. */
export async function refreshAdminAccess() {
    const button = document.getElementById('admin-btn');
    if (!button) return;

    const identity = getIdentity();
    if (!identity || identity.getPrincipal().isAnonymous()) {
        button.classList.add('hidden');
        return;
    }

    try {
        const actor = await getAdministratorActor();
        const isAdmin = await actor.callerIsAdmin();
        button.classList.toggle('hidden', !isAdmin);
    } catch (error) {
        log.error('Failed to check admin access:', error);
        button.classList.add('hidden');
    }
}

/** Read Administrator's cycle balance into the admin tab. */
export async function refreshAdministratorCycles() {
    const balanceEl = document.getElementById('administrator-cycles-balance');
    if (!balanceEl) return;

    try {
        const actor = await getAdministratorActor();
        const balance = await actor.getCyclesBalance();
        balanceEl.textContent = balance && balance.length > 0
            ? formatCycles(balance[0])
            : 'Unavailable';
    } catch (error) {
        log.error('Failed to read Administrator cycles:', error);
        balanceEl.textContent = 'Unavailable';
    }
}

/** Load registered users only when the Admin tab is opened or refreshed. */
export async function refreshAdminDirectory() {
    const list = document.getElementById('admin-users-list');
    if (!list) return;
    list.innerHTML = '';
    try {
        const actor = await getAdministratorActor();
        const rows = registeredUserRows(await actor.getAllRegisteredUsers());
        if (!rows.length) {
            list.textContent = 'No registered users.';
            return;
        }
        const table = document.createElement('table');
        table.className = 'friends-table';
        const header = document.createElement('tr');
        for (const title of ['User', 'Node']) {
            const th = document.createElement('th');
            th.textContent = title;
            header.appendChild(th);
        }
        table.appendChild(header);
        for (const row of rows) {
            const tr = document.createElement('tr');
            const userCell = document.createElement('td');
            try {
                renderPerson(userCell, await lookupPersonLabel(actor, Principal.fromText(row.user)));
            } catch {
                userCell.textContent = row.user;
            }
            const nodeCell = document.createElement('td');
            nodeCell.className = 'principal-id';
            nodeCell.textContent = row.node;
            tr.appendChild(userCell);
            tr.appendChild(nodeCell);
            table.appendChild(tr);
        }
        list.appendChild(table);
    } catch (error) {
        log.error('Failed to read registered users:', error);
        list.textContent = 'Could not load registered users.';
    }
}

async function lookupNodeStatus() {
    const input = document.getElementById('admin-node-status-principal');
    const resultEl = document.getElementById('admin-node-status-result');
    const parsed = parsePrincipalInput(input && input.value);
    if (!parsed.ok) {
        if (resultEl) resultEl.textContent = parsed.error;
        return;
    }
    try {
        const actor = await getAdministratorActor();
        const status = await actor.getNodeStatus(parsed.principal);
        const value = Array.isArray(status) ? status[0] : status;
        if (resultEl) resultEl.textContent = formatNodeStatus(value || null);
    } catch (error) {
        log.error('Failed to read node status:', error);
        if (resultEl) resultEl.textContent = 'Could not read node status.';
    }
}

async function topUpNode() {
    const principalInput = document.getElementById('admin-topup-principal');
    const amountInput = document.getElementById('admin-topup-amount');
    const parsedPrincipal = parsePrincipalInput(principalInput && principalInput.value);
    const parsedAmount = parseCycleAmount(amountInput && amountInput.value);
    if (!parsedPrincipal.ok) {
        await showNoticeDialog({ title: 'Top up node', message: parsedPrincipal.error });
        return;
    }
    if (!parsedAmount.ok) {
        await showNoticeDialog({ title: 'Top up node', message: parsedAmount.error });
        return;
    }
    const confirmed = await showConfirmDialog({
        title: 'Top up node',
        message: topUpConfirmMessage(parsedPrincipal.text, parsedAmount.amount),
        confirmLabel: 'Top up',
        cancelLabel: 'Cancel',
        danger: true,
    });
    if (!confirmed) return;
    try {
        const actor = await getAdministratorActor();
        await actor.topUpNodeCycles(parsedPrincipal.principal, parsedAmount.amount);
        setAdminActionStatus(`Topped up ${parsedAmount.amount.toString()} cycles for ${parsedPrincipal.text}.`);
        await showNoticeDialog({
            title: 'Top up node',
            message: `Sent ${parsedAmount.amount.toString()} cycles to ${parsedPrincipal.text}.`,
        });
    } catch (error) {
        const message = error && error.message ? error.message : String(error);
        await showNoticeDialog({ title: 'Top up node', message: 'Error: ' + message });
    }
}

async function setBlocked(block) {
    const input = document.getElementById('admin-block-principal');
    const parsed = parsePrincipalInput(input && input.value);
    if (!parsed.ok) {
        await showNoticeDialog({ title: block ? 'Block user' : 'Unblock user', message: parsed.error });
        return;
    }
    const confirmed = await showConfirmDialog({
        title: block ? 'Block user' : 'Unblock user',
        message: blockConfirmMessage(parsed.text, block),
        confirmLabel: block ? 'Block' : 'Unblock',
        cancelLabel: 'Cancel',
        danger: block,
    });
    if (!confirmed) return;
    try {
        const actor = await getAdministratorActor();
        await actor.blockUser(parsed.principal, block);
        setAdminActionStatus(`${block ? 'Blocked' : 'Unblocked'} ${parsed.text}.`);
        await showNoticeDialog({
            title: block ? 'Block user' : 'Unblock user',
            message: `${parsed.text} is now ${block ? 'blocked' : 'unblocked'}.`,
        });
    } catch (error) {
        const message = error && error.message ? error.message : String(error);
        await showNoticeDialog({ title: block ? 'Block user' : 'Unblock user', message: 'Error: ' + message });
    }
}

async function transferAdmin() {
    const input = document.getElementById('admin-set-principal');
    const parsed = parsePrincipalInput(input && input.value);
    if (!parsed.ok) {
        await showNoticeDialog({ title: 'Set admin', message: parsed.error });
        return;
    }
    const confirmed = await showConfirmDialog({
        title: 'Set admin',
        message: setAdminConfirmMessage(parsed.text),
        confirmLabel: 'Set admin',
        cancelLabel: 'Cancel',
        danger: true,
    });
    if (!confirmed) return;
    try {
        const actor = await getAdministratorActor();
        await actor.setAdmin(parsed.principal);
        setAdminActionStatus(`Admin is now ${parsed.text}.`);
        await showNoticeDialog({
            title: 'Set admin',
            message: `Administrator admin is now ${parsed.text}.`,
        });
        await refreshAdminAccess();
    } catch (error) {
        const message = error && error.message ? error.message : String(error);
        await showNoticeDialog({ title: 'Set admin', message: 'Error: ' + message });
    }
}

let auditOffset = 0;

/** Load the Administrator audit log only when the Admin tab is opened or refreshed. */
export async function refreshAuditLog({ reset = true } = {}) {
    const list = document.getElementById('admin-audit-log');
    if (!list) return;
    if (reset) {
        auditOffset = 0;
        list.innerHTML = '';
    }
    try {
        const actor = await getAdministratorActor();
        if (!actor.getAuditLog) {
            list.textContent = 'Audit log is unavailable.';
            return;
        }
        const entries = await actor.getAuditLog(auditOffset, AUDIT_PAGE_SIZE);
        const rows = auditLogRows(entries);
        if (!rows.length) {
            if (!auditOffset) list.textContent = 'No audit entries yet.';
            return;
        }
        let table = list.querySelector ? list.querySelector('table') : null;
        if (!table) {
            table = document.createElement('table');
            table.className = 'friends-table';
            const header = document.createElement('tr');
            for (const title of ['Time', 'User', 'Action', 'Details']) {
                const th = document.createElement('th');
                th.textContent = title;
                header.appendChild(th);
            }
            table.appendChild(header);
            list.appendChild(table);
        }
        for (const row of rows) {
            const tr = document.createElement('tr');
            for (const value of [row.time, row.user, row.action, row.details]) {
                const td = document.createElement('td');
                td.textContent = value;
                tr.appendChild(td);
            }
            table.appendChild(tr);
        }
        auditOffset += rows.length;
    } catch (error) {
        log.error('Failed to read audit log:', error);
        list.textContent = 'Could not load the audit log.';
    }
}

/**
 * Initialize admin panel.
 * @returns {void}
 * Side effect: Touches the DOM.
 */
export function initAdminPanel() {
    const refreshBtn = document.getElementById('refresh-administrator-cycles-btn');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
            refreshAdministratorCycles();
        });
    }
    const refreshUsersBtn = document.getElementById('refresh-admin-users-btn');
    if (refreshUsersBtn) {
        refreshUsersBtn.addEventListener('click', () => {
            refreshAdminDirectory();
        });
    }
    const statusBtn = document.getElementById('admin-node-status-btn');
    if (statusBtn) statusBtn.addEventListener('click', () => lookupNodeStatus());
    const topUpBtn = document.getElementById('admin-topup-btn');
    if (topUpBtn) topUpBtn.addEventListener('click', () => topUpNode());
    const blockBtn = document.getElementById('admin-block-btn');
    if (blockBtn) blockBtn.addEventListener('click', () => setBlocked(true));
    const unblockBtn = document.getElementById('admin-unblock-btn');
    if (unblockBtn) unblockBtn.addEventListener('click', () => setBlocked(false));
    const setAdminBtn = document.getElementById('admin-set-btn');
    if (setAdminBtn) setAdminBtn.addEventListener('click', () => transferAdmin());
    const refreshAuditBtn = document.getElementById('refresh-admin-audit-btn');
    if (refreshAuditBtn) {
        refreshAuditBtn.addEventListener('click', () => {
            refreshAuditLog({ reset: true });
        });
    }
    const moreAuditBtn = document.getElementById('admin-audit-more-btn');
    if (moreAuditBtn) {
        moreAuditBtn.addEventListener('click', () => {
            refreshAuditLog({ reset: false });
        });
    }
}
