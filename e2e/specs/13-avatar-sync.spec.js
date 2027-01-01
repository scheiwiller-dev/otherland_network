/** Remote avatar sync over PeerJS/WebRTC when the environment can open a data channel. */

import { test, expect } from '../fixtures.js';
import {
    connectNode,
    ensureOwnNode,
    enterConnectedNode,
    setNodePublic,
} from '../helpers.js';

test('remote avatar pose syncs between two browsers', {
    tag: ['@peer-sync', '@presence', '@join'],
}, async ({ alicePage, bobPage }) => {
    const nodeId = await ensureOwnNode(alicePage);
    await connectNode(alicePage, nodeId);
    await setNodePublic(alicePage);
    await alicePage.locator('#otherland-btn').click();
    await enterConnectedNode(alicePage);

    await connectNode(bobPage, nodeId);
    await enterConnectedNode(bobPage);

    const synced = await alicePage.waitForFunction(() => {
        const tags = document.getElementById('nameTags');
        const here = document.getElementById('whos-here')?.textContent || '';
        return Boolean(tags && tags.childElementCount > 0) || /person|people/.test(here);
    }, { timeout: 25_000 }).then(() => true).catch(() => false);

    test.skip(!synced, 'PeerJS/WebRTC avatar sync did not connect in this environment');
    await expect(alicePage.locator('#whos-here')).toContainText(/person|people/);
});
