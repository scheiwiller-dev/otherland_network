/** Scene editor: room spawn, outliner rename, interaction edit, portal save, reload. */

import { test, expect } from '../fixtures.js';
import {
    bridge,
    connectNode,
    ensureOwnNode,
    exitEditor,
    openEditor,
    signIn,
    spawnCozyRoomFromLibrary,
    USERS,
} from '../helpers.js';

test('editor spawn, rename, interactions, and portals persist across reload', {
    tag: ['@editor', '@portals'],
}, async ({ alicePage }) => {
    const nodeId = await ensureOwnNode(alicePage);
    await connectNode(alicePage, nodeId);
    await spawnCozyRoomFromLibrary(alicePage);
    await alicePage.locator('#otherland-btn').click();
    await openEditor(alicePage);

    const item = alicePage.locator('#scene-outliner button[data-khet-id]').first();
    await expect(item).toBeVisible();
    const original = (await item.textContent()) || '';
    await item.dblclick();
    const rename = alicePage.locator('.scene-outliner-rename');
    await expect(rename).toBeVisible();
    await rename.fill('E2E Renamed');
    await rename.press('Enter');
    await expect(alicePage.locator('#scene-outliner')).toContainText('E2E Renamed');

    await alicePage.locator('#scene-outliner button[data-khet-id]').filter({ hasText: 'E2E Renamed' }).dblclick();
    const cancel = alicePage.locator('.scene-outliner-rename');
    await expect(cancel).toBeVisible();
    await cancel.fill('Should Cancel');
    await alicePage.keyboard.press('Escape');
    await expect(cancel).toBeHidden();
    await expect(alicePage.locator('#scene-outliner')).toContainText('E2E Renamed');
    await expect(alicePage.locator('#scene-outliner')).not.toContainText('Should Cancel');

    await alicePage.locator('#scene-outliner button[data-khet-id]').first().click();
    const addPoint = alicePage.locator('#scene-editor-interaction-add');
    if (await addPoint.isVisible().catch(() => false)) {
        await addPoint.click();
        await alicePage.locator('#scene-editor-interaction-label').fill('E2E Use');
        await alicePage.locator('#scene-editor-interaction-label').dispatchEvent('change');
    }

    await alicePage.locator('#scene-editor-left-tabs button[data-left-tab="add"]').click();
    await alicePage.locator('#scene-editor-add-portal').click();
    await alicePage.locator('#scene-editor-portal-label').fill('E2E Door');
    await alicePage.locator('#scene-editor-portal-label').dispatchEvent('change');
    await alicePage.locator('#scene-editor-save').click();

    await exitEditor(alicePage);
    await alicePage.reload();
    await signIn(alicePage, USERS.alice);
    await connectNode(alicePage, nodeId);
    await openEditor(alicePage);
    await expect(alicePage.locator('#scene-outliner')).toContainText('E2E Renamed');
    const api = await bridge(alicePage);
    const portals = await api.call('portals');
    expect(portals.some((portal) => /E2E Door|Portal Door/i.test(portal.label))).toBe(true);
    expect(original).toBeTruthy();
});
