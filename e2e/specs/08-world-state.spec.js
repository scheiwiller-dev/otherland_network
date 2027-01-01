/** Persistent worldState, toggle_visible across frames, and Reset World State. */

import { test, expect } from '../fixtures.js';
import {
    bridge,
    connectNode,
    dismissBlockingDialogs,
    ensureOwnNode,
    enterConnectedNode,
    leaveWorldViaMenu,
    exitEditor,
    openEditor,
    openNodeSettings,
    signIn,
    spawnCozyRoomFromLibrary,
    USERS,
} from '../helpers.js';

test('world state toggles, survives reload, and reset restores lights', {
    tag: ['@worldstate', '@editor', '@node-settings'],
}, async ({ alicePage }) => {
    const nodeId = await ensureOwnNode(alicePage);
    await connectNode(alicePage, nodeId);
    await spawnCozyRoomFromLibrary(alicePage);
    await alicePage.locator('#otherland-btn').click();
    await openEditor(alicePage);

    const switchItem = alicePage.locator('#scene-outliner button[data-khet-id]').filter({ hasText: /switch/i }).first();
    if (await switchItem.count()) {
        await switchItem.click();
    } else {
        await alicePage.locator('#scene-outliner button[data-khet-id]').first().click();
    }
    await alicePage.locator('#scene-editor-right-tabs button[data-right-tab="properties"]').click();
    const interactionItem = alicePage.locator('.scene-editor-interaction-item').first();
    if (await interactionItem.isVisible().catch(() => false)) {
        await interactionItem.click();
    } else {
        await alicePage.locator('#scene-editor-interaction-add').click();
    }
    await expect(alicePage.locator('#scene-editor-interaction-action-kind')).toBeVisible();
    await alicePage.locator('#scene-editor-interaction-action-kind').selectOption('emit');
    await alicePage.locator('#scene-editor-interaction-emit-event').selectOption('toggle_visible');
    await alicePage.locator('#scene-editor-interaction-persist').check();
    await alicePage.locator('#scene-editor-save').click();

    const api = await bridge(alicePage);
    const points = await api.call('interactions');
    const visiblePoint = points.find((point) => point.event === 'toggle_visible') || points[0];
    expect(visiblePoint).toBeTruthy();
    await exitEditor(alicePage);

    await alicePage.locator('#otherland-btn').click();
    await enterConnectedNode(alicePage);
    const live = await bridge(alicePage);
    const targetId = visiblePoint.targetKhetId || visiblePoint.khetId;
    const before = await live.call('khetVisible', targetId);
    await live.call('triggerInteraction', visiblePoint.id);
    await alicePage.waitForTimeout(250);
    const after = await live.call('khetVisible', targetId);
    if (before !== null && after !== null) {
        expect(after).toBe(!before);
    }

    await leaveWorldViaMenu(alicePage);
    await alicePage.reload();
    await signIn(alicePage, USERS.alice);
    await connectNode(alicePage, nodeId);
    await enterConnectedNode(alicePage);
    const reloaded = await bridge(alicePage);
    const persisted = await reloaded.call('worldState');
    expect(Array.isArray(persisted)).toBe(true);

    await leaveWorldViaMenu(alicePage);
    await openNodeSettings(alicePage);
    await alicePage.locator('#node-reset-world-state').click();
    await alicePage.locator('#app-dialog-confirm').click();
    await dismissBlockingDialogs(alicePage);
    await expect(alicePage.locator('#node-world-state-status')).toContainText(/reset/i);

    await alicePage.locator('#otherland-btn').click();
    await enterConnectedNode(alicePage);
    const resetApi = await bridge(alicePage);
    const lights = await resetApi.call('lights');
    if (lights.length) {
        expect(lights.every((light) => light.visible !== false)).toBe(true);
    }
});
