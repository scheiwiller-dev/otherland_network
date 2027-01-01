/** TreeHouse local persistence and always-unlocked TreeHouse Settings. */

import { test, expect } from '../fixtures.js';
import { continueAsGuest, enterTreehouse, spawnCozyRoomFromLibrary } from '../helpers.js';

test('treehouse persists across reload and settings stay unlocked', {
    tag: ['@treehouse'],
}, async ({ page }) => {
    await continueAsGuest(page);
    const settings = page.locator('#node-config-btn');
    await expect(settings).toBeVisible();
    await expect(settings).not.toHaveClass(/future-update/);
    await settings.click();
    await expect(page.locator('#node-config-tab')).toBeVisible();
    await expect(page.locator('#locked-feature-modal')).toBeHidden();

    await page.locator('#otherland-btn').click();
    await spawnCozyRoomFromLibrary(page);
    const stored = await page.evaluate(() => localStorage.getItem('localKhets'));
    expect(stored).toBeTruthy();
    expect(stored.length).toBeGreaterThan(10);

    await page.reload();
    await continueAsGuest(page);
    await expect(page.locator('#node-config-btn')).not.toHaveClass(/future-update/);
    const again = await page.evaluate(() => localStorage.getItem('localKhets'));
    expect(again).toBe(stored);

    await enterTreehouse(page);
    await expect(page.locator('#guiLayer')).toBeVisible();
});
