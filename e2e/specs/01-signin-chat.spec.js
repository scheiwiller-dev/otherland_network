/** Sign-in, node creation, join, and bidirectional node chat. */

import { test, expect } from '../fixtures.js';
import {
    connectNode,
    ensureOwnNode,
    enterConnectedNode,
    sendChat,
    setNodePublic,
    USERS,
} from '../helpers.js';

test('two users sign in, create a node, join, and chat both ways', {
    tag: ['@smoke', '@join', '@directory'],
}, async ({ alicePage, bobPage }) => {
    const nodeId = await ensureOwnNode(alicePage);
    await connectNode(alicePage, nodeId);
    await setNodePublic(alicePage);
    await alicePage.locator('#otherland-btn').click();
    await enterConnectedNode(alicePage);

    await bobPage.locator('#refresh-node-list-btn').click();
    await connectNode(bobPage, nodeId);
    await enterConnectedNode(bobPage);

    await sendChat(alicePage, 'hello from alice');
    await expect(bobPage.locator('#chat-messages')).toContainText('hello from alice', { timeout: 20_000 });

    await sendChat(bobPage, 'hello from bob');
    await expect(alicePage.locator('#chat-messages')).toContainText('hello from bob', { timeout: 20_000 });

    await expect(alicePage.locator('#app-topbar-user')).toContainText(USERS.alice.username);
    await expect(bobPage.locator('#app-topbar-user')).toContainText(USERS.bob.username);
});
