/** Shared Playwright flows for sign-in, nodes, worlds, and the e2e bridge. */

import { expect } from '@playwright/test';

export const USERS = {
    alice: { id: 'alice', username: 'AliceE2E' },
    bob: { id: 'bob', username: 'BobE2E' },
};

export function appUrl(userId, extra = {}) {
    const params = new URLSearchParams({ e2e: '1', e2eGraceSeconds: '3', ...extra });
    if (userId) params.set('e2eUser', userId);
    return `/?${params.toString()}`;
}

export async function waitForBridge(page) {
    await page.waitForFunction(() => window.__otherlandE2e && (window.__otherlandE2e.ready === true || window.__otherlandE2e.principal));
    await page.evaluate(async () => {
        if (window.__otherlandE2e?.ready && typeof window.__otherlandE2e.ready.then === 'function') {
            window.__otherlandE2e = await window.__otherlandE2e.ready;
        }
    });
}

export async function bridge(page) {
    await waitForBridge(page);
    return {
        call: (method, ...args) => page.evaluate(async ({ method, args }) => {
            const api = window.__otherlandE2e?.ready?.then
                ? await window.__otherlandE2e.ready
                : window.__otherlandE2e;
            const value = api[method];
            return typeof value === 'function' ? value.apply(api, args) : value;
        }, { method, args }),
    };
}

export async function dismissBlockingDialogs(page) {
    for (let attempt = 0; attempt < 6; attempt += 1) {
        let dismissed = false;
        const claim = page.locator('#admin-claim-modal');
        if (await claim.isVisible().catch(() => false)) {
            await page.locator('#admin-claim-dismiss').click();
            dismissed = true;
        }
        const notice = page.locator('#app-dialog-modal');
        if (await notice.isVisible().catch(() => false)) {
            await page.locator('#app-dialog-confirm').click();
            dismissed = true;
        }
        const locked = page.locator('#locked-feature-modal');
        if (await locked.isVisible().catch(() => false)) {
            await page.locator('#locked-feature-close').click();
            dismissed = true;
        }
        if (!dismissed) return;
    }
}

export async function completeUsername(page, username) {
    const screen = page.locator('#username-screen');
    const menu = page.locator('#main-menu');
    await expect.poll(async () => {
        if (await menu.isVisible().catch(() => false)) return 'menu';
        if (await screen.isVisible().catch(() => false)) return 'username';
        return '';
    }, { timeout: 30_000 }).not.toBe('');
    if (await screen.isVisible().catch(() => false)) {
        await page.locator('#username-input').fill(username);
        await page.locator('#save-username-btn').click();
        await expect(page.locator('#username-error')).toBeHidden();
    }
}

export async function signIn(page, user) {
    await page.goto(appUrl(user.id));
    await completeUsername(page, user.username);
    await dismissBlockingDialogs(page);
    await expect(page.locator('#main-menu')).toBeVisible();
    await waitForBridge(page);
}

export async function continueAsGuest(page) {
    await page.goto(appUrl(''));
    const guest = page.locator('#continue-guest-btn');
    await expect(guest).toBeVisible({ timeout: 30_000 });
    await guest.click();
    await expect(page.locator('#main-menu')).toBeVisible();
}

export async function ensureOwnNode(page) {
    await page.locator('#otherland-btn').click();
    await page.locator('#refresh-node-list-btn').click();
    const api = await bridge(page);
    let node = await api.call('node');
    if (node.owned?.length) return node.owned[0];
    await page.locator('#request-new-canister').click();
    await expect(page.locator('#node-request-error')).toHaveText('', { timeout: 90_000 });
    await expect.poll(async () => {
        const next = await api.call('node');
        return next.owned?.[0] || '';
    }, { timeout: 90_000 }).not.toBe('');
    node = await api.call('node');
    return node.owned[0];
}

export async function connectNode(page, canisterId) {
    await page.locator('#otherland-btn').click();
    await page.locator('#refresh-node-list-btn').click();
    const row = page.locator(`#node-table tr[data-canister-id="${canisterId}"]`);
    await expect(row).toBeVisible({ timeout: 45_000 });
    await row.locator('.connect-btn').click();
    await expect(page.locator('#enter-node-btn')).toBeVisible();
}

export async function connectOwnTreehouse(page) {
    await page.locator('#otherland-btn').click();
    const row = page.locator('#treehouse-table tr[data-treehouse-id]').first();
    await expect(row).toBeVisible();
    const button = row.locator('.connect-btn');
    const label = (await button.textContent()) || '';
    if (!/disconnect/i.test(label)) {
        await button.click();
    }
}

export async function chooseAvatarAndEnter(page, { custom = false } = {}) {
    const picker = page.locator('#avatar-picker-modal');
    await expect(picker).toBeVisible({ timeout: 30_000 });
    const options = picker.locator('.avatar-picker-option');
    await expect(options.first()).toBeVisible({ timeout: 15_000 });
    if (custom) {
        const option = picker.locator('.avatar-picker-option[data-kind="custom"]').first();
        await expect(option).toBeVisible();
        await option.click();
    } else if (!(await picker.locator('.avatar-picker-option.is-selected').count())) {
        await options.first().click();
    }
    await picker.locator('#avatar-picker-enter').click();
    await expect(picker).toBeHidden({ timeout: 15_000 });
    await expect(page.locator('#guiLayer')).toBeVisible({ timeout: 120_000 });
    await dismissBlockingDialogs(page);
}

export async function bringNodeOnline(page) {
    await dismissBlockingDialogs(page);
    await page.locator('#otherland-btn').click();
    const live = page.locator('#flag-node-live-btn');
    const maintenanceRow = page.locator('#node-table tr[data-canister-id]').filter({ hasText: /Maintenance/i });
    const needsLive = (await live.isVisible().catch(() => false))
        || (await maintenanceRow.count()) > 0
        || /Maintenance/i.test(await page.locator('#app-topbar').innerText().catch(() => ''));
    if (!needsLive) return;
    await live.click({ force: true });
    const dialog = page.locator('#app-dialog-modal');
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await page.locator('#app-dialog-confirm').click();
    await expect(dialog).toBeHidden();
}

export async function enterConnectedNode(page, options) {
    await bringNodeOnline(page);
    const api = await bridge(page);
    try {
        await api.call('bringWorldOnline');
    } catch {
        // UI Bring Online already ran, or the world was live.
    }
    await dismissBlockingDialogs(page);
    await page.locator('#enter-node-btn').click();
    const unavailable = page.getByRole('dialog', { name: 'World unavailable' });
    if (await unavailable.isVisible().catch(() => false)) {
        await page.locator('#app-dialog-confirm').click();
        await bringNodeOnline(page);
        await page.locator('#enter-node-btn').click();
    }
    await chooseAvatarAndEnter(page, options);
}

export async function enterTreehouse(page) {
    await connectOwnTreehouse(page);
    await page.locator('#enter-treehouse-btn').click();
    await chooseAvatarAndEnter(page);
}

export async function leaveWorldViaMenu(page) {
    await dismissBlockingDialogs(page);
    if (await page.locator('#main-menu').isVisible().catch(() => false)
        && !(await page.locator('#guiLayer').isVisible().catch(() => false))) {
        return;
    }
    await page.keyboard.press('Escape');
    const gameMenu = page.locator('#game-menu');
    if (!(await gameMenu.isVisible().catch(() => false))) {
        await page.keyboard.press('Escape');
    }
    await expect(gameMenu).toBeVisible({ timeout: 10_000 });
    await page.locator('#home-btn').click();
    await dismissBlockingDialogs(page);
    await expect(page.locator('#main-menu')).toBeVisible({ timeout: 15_000 });
}

export async function openNodeSettings(page) {
    if (await page.locator('#node-settings-tab').isVisible().catch(() => false)) return;
    await page.locator('#otherland-btn').click();
    await expect(page.locator('#node-settings-btn')).toBeVisible();
    await page.locator('#node-settings-btn').click();
    await expect(page.locator('#node-settings-tab')).toBeVisible();
}

export async function addPortalInEditor(page) {
    await page.locator('#scene-editor-left-tabs button[data-left-tab="add"]').click();
    await expect(page.locator('#scene-editor-add-portal')).toBeVisible();
    await page.locator('#scene-editor-add-portal').click();
}

export async function setNodeAccessMode(page, mode) {
    await openNodeSettings(page);
    const select = page.locator('#node-access-mode');
    await expect(select).toBeVisible();
    await expect.poll(async () => {
        await dismissBlockingDialogs(page);
        if ((await select.inputValue()) === mode) return mode;
        await select.selectOption(mode);
        return select.inputValue();
    }, { timeout: 30_000 }).toBe(mode);
    await dismissBlockingDialogs(page);
}

export async function setNodePublic(page) {
    await setNodeAccessMode(page, 'public');
}

export async function sendChat(page, text) {
    await dismissBlockingDialogs(page);
    await page.locator('#chat-input').fill(text);
    await dismissBlockingDialogs(page);
    await page.locator('#send-chat-btn').click();
}

export async function spawnCozyRoomFromLibrary(page) {
    const api = await bridge(page);
    const node = await api.call('node');
    if (node.worldConnected && (node.nodeType === 2 || node.nodeType === 0)) {
        const existing = await page.evaluate(async () => {
            const bridgeApi = window.__otherlandE2e?.ready?.then
                ? await window.__otherlandE2e.ready
                : window.__otherlandE2e;
            return (bridgeApi.khets() || []).length;
        });
        if (existing > 0) return;
    }
    await page.locator('#library-btn').click();
    await page.locator('#library-section-tabs button[data-section="templates"]').click();
    const card = page.locator('#library-templates-list [data-id="cozy-room"]');
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: 'Spawn Room' }).click();
    const addAlongside = page.getByRole('button', { name: 'Add alongside existing' });
    const message = page.locator('#library-templates-message');
    const started = Date.now();
    while (Date.now() - started < 20_000) {
        if (await addAlongside.isVisible().catch(() => false)) {
            await addAlongside.click();
            break;
        }
        const text = (await message.textContent()) || '';
        if (/Spawned Cozy Room|Could not|Open your|cancelled/i.test(text)) break;
        await page.waitForTimeout(250);
    }
    await expect(message).toContainText(/Spawned Cozy Room/i, { timeout: 180_000 });
}

export async function leaveWorldIfPresent(page) {
    const gui = page.locator('#guiLayer');
    if (!(await gui.isVisible().catch(() => false))) return;
    await leaveWorldViaMenu(page);
}

export async function leaveNodeSessions(page) {
    await leaveWorldIfPresent(page).catch(() => {});
    const api = await bridge(page);
    const node = await api.call('node');
    const ids = [...new Set([node.nodeId, ...(node.owned || [])].filter(Boolean))];
    for (const id of ids) {
        if (id === 'TreeHouse') continue;
        try {
            await api.call('leaveSession', id);
        } catch {
            // Session may already be gone.
        }
        try {
            await expect.poll(async () => Number(await api.call('livePlayerCount', id)), { timeout: 8_000 }).toBe(0);
        } catch {
            // Other visitors can keep the count above zero until they leave.
        }
    }
}

export async function openEditor(page) {
    await dismissBlockingDialogs(page);
    await leaveNodeSessions(page);
    await page.locator('#otherland-btn').click();
    const hud = page.locator('#scene-editor-hud');
    const countdown = page.getByRole('button', { name: 'Start Maintenance Countdown' });
    for (let attempt = 0; attempt < 3; attempt += 1) {
        await page.locator('#edit-node-btn').click();
        await Promise.race([
            hud.waitFor({ state: 'visible', timeout: 20_000 }),
            countdown.waitFor({ state: 'visible', timeout: 20_000 }),
        ]).catch(() => {});
        if (await hud.isVisible().catch(() => false)) return;
        if (await countdown.isVisible().catch(() => false)) {
            await page.getByRole('button', { name: 'Cancel' }).click();
            await expect(countdown).toBeHidden();
            await leaveNodeSessions(page);
            await page.waitForTimeout(1500);
            continue;
        }
    }
    await expect(hud).toBeVisible({ timeout: 60_000 });
}

export async function exitEditor(page) {
    await page.locator('#scene-editor-exit').click();
    await expect(page.locator('#main-menu')).toBeVisible();
    await bringNodeOnline(page);
}
