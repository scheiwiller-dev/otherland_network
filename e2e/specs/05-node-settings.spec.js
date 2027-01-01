/** Upgrade Node keeps world content; Auto-upgrade persists across reload. */

import { test, expect } from '../fixtures.js';
import {
    bridge,
    connectNode,
    dismissBlockingDialogs,
    ensureOwnNode,
    addPortalInEditor,
    exitEditor,
    openEditor,
    openNodeSettings,
    signIn,
    spawnCozyRoomFromLibrary,
    USERS,
} from '../helpers.js';

test('upgrade keeps objects and auto-upgrade survives reload', {
    tag: ['@node-settings', '@editor', '@portals'],
}, async ({ alicePage }) => {
    const nodeId = await ensureOwnNode(alicePage);
    await connectNode(alicePage, nodeId);
    await spawnCozyRoomFromLibrary(alicePage);
    await alicePage.locator('#otherland-btn').click();
    await openEditor(alicePage);
    await addPortalInEditor(alicePage);
    const api = await bridge(alicePage);
    await expect.poll(async () => (await api.call('khets')).length).toBeGreaterThan(0);
    let before = await api.call('khets');
    await expect.poll(async () => {
        const next = await api.call('khets');
        const stable = next.length === before.length;
        before = next;
        return stable;
    }).toBe(true);
    const portalsBefore = await api.call('portals');
    const interactionsBefore = await api.call('interactions');
    await exitEditor(alicePage);

    await openNodeSettings(alicePage);
    await alicePage.locator('#node-upgrade-btn').click();
    await dismissBlockingDialogs(alicePage);
    await expect(alicePage.locator('#node-upgrade-status')).toContainText(/upgraded|already/i, { timeout: 60_000 });

    await alicePage.locator('#node-auto-upgrade-toggle').check();
    await expect(alicePage.locator('#node-auto-upgrade-toggle')).toBeChecked();

    await alicePage.reload();
    await signIn(alicePage, USERS.alice);
    await connectNode(alicePage, nodeId);
    await openNodeSettings(alicePage);
    await expect(alicePage.locator('#node-auto-upgrade-toggle')).toBeChecked();

    await alicePage.locator('#otherland-btn').click();
    await openEditor(alicePage);
    const afterApi = await bridge(alicePage);
    const after = await afterApi.call('khets');
    expect(after.length).toBe(before.length);
    expect((await afterApi.call('portals')).length).toBe(portalsBefore.length);
    expect((await afterApi.call('interactions')).length).toBe(interactionsBefore.length);
});
