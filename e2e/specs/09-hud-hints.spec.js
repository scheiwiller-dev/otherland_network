/** HUD action hints with a custom avatar near interactions and portals. */

import { test, expect } from '../fixtures.js';
import {
    bridge,
    connectNode,
    ensureOwnNode,
    enterConnectedNode,
    exitEditor,
    openEditor,
    spawnCozyRoomFromLibrary,
} from '../helpers.js';

test('custom avatar shows and clears HUD hints near interactions and portals', {
    tag: ['@hud', '@editor', '@portals', '@join'],
}, async ({ alicePage }) => {
    await alicePage.locator('#library-btn').click();
    await alicePage.locator('#library-section-tabs button[data-section="starter"]').click();
    await alicePage.locator('#library-starter-tbody tr[data-id="floor-tile-4x4"]').click();
    await expect(alicePage.locator('#library-starter-save-btn')).toBeVisible();
    await alicePage.locator('#library-starter-save-btn').click();
    await expect(alicePage.locator('#library-starter-message')).toContainText(/saved|library|already/i);

    await alicePage.locator('#profile-btn').click();
    await expect(alicePage.locator('#profile-avatar-library option')).not.toHaveCount(0);
    const libraryValue = await alicePage.locator('#profile-avatar-library option').first().getAttribute('value');
    await alicePage.locator('#profile-avatar-library').selectOption(libraryValue);
    await alicePage.locator('#profile-avatar-name').fill('E2E Custom');
    await alicePage.locator('#profile-avatar-add').click();
    await expect(alicePage.locator('#profile-avatar-list')).toContainText('E2E Custom');

    const nodeId = await ensureOwnNode(alicePage);
    await connectNode(alicePage, nodeId);
    await spawnCozyRoomFromLibrary(alicePage);
    await alicePage.locator('#otherland-btn').click();
    await openEditor(alicePage);
    await alicePage.locator('#scene-editor-left-tabs button[data-left-tab="add"]').click();
    await alicePage.locator('#scene-editor-add-portal').click();
    await exitEditor(alicePage);

    await alicePage.locator('#otherland-btn').click();
    await enterConnectedNode(alicePage, { custom: true });
    const api = await bridge(alicePage);
    const points = await api.call('interactions');
    expect(points.length).toBeGreaterThan(0);
    const pos = await api.call('interactionWorldPosition', points[0].id);
    expect(pos).toBeTruthy();
    await api.call('teleport', pos.x, pos.y, pos.z);
    await expect.poll(async () => api.call('refreshHints'), { timeout: 10_000 })
        .toMatch(/\[E\]|\[F\]|Interact|Open|Sit|Toggle|Read/i);

    await api.call('teleport', (pos.x || 0) + 40, pos.y || 0, (pos.z || 0) + 40);
    await expect.poll(async () => api.call('refreshHints'), { timeout: 10_000 })
        .not.toMatch(/\[E\]|\[F\] Enter/i);
});
