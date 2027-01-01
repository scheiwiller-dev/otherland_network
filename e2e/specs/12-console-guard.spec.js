/** Global guard coverage: a clean signed-in load must not raise page or console errors. */

import { test, expect } from '../fixtures.js';

test('signed-in home stays free of unexpected console errors', {
    tag: ['@smoke'],
}, async ({ alicePage }) => {
    await expect(alicePage.locator('#main-menu')).toBeVisible();
    await expect(alicePage.locator('#app-topbar')).toBeVisible();
});
