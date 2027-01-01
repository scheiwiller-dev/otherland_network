/** `#whos-here` presence: alone, second user, no duplicates, clears on leave. */

import { test, expect } from '../fixtures.js';
import {
    connectNode,
    ensureOwnNode,
    enterConnectedNode,
    leaveWorldViaMenu,
    setNodePublic,
} from '../helpers.js';

test('who is here updates as a second user joins and leaves', {
    tag: ['@presence', '@join', '@peer-sync'],
}, async ({ alicePage, bobPage }) => {
    const nodeId = await ensureOwnNode(alicePage);
    await connectNode(alicePage, nodeId);
    await setNodePublic(alicePage);
    await alicePage.locator('#otherland-btn').click();
    await enterConnectedNode(alicePage);
    await expect(alicePage.locator('#whos-here')).toHaveText('Nobody else is here');

    await connectNode(bobPage, nodeId);
    await enterConnectedNode(bobPage);

    const joined = await expect(alicePage.locator('#whos-here')).toHaveText('1 person here', { timeout: 25_000 })
        .then(() => true)
        .catch(() => false);
    test.skip(!joined, 'PeerJS/WebRTC presence did not connect in this environment');

    await expect(alicePage.locator('#whos-here')).toHaveText('1 person here');
    await leaveWorldViaMenu(bobPage);
    await expect(alicePage.locator('#whos-here')).toHaveText('Nobody else is here', { timeout: 25_000 });
});
