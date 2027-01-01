/** Typed joinSession results: ok, conflict in maintenance, unauthorized on a private node. */

import { test, expect } from '../fixtures.js';
import { bridge, connectNode, ensureOwnNode, setNodeAccessMode, setNodePublic } from '../helpers.js';

function errorKey(result) {
    const err = result?.err;
    if (!err || typeof err !== 'object') return '';
    return Object.keys(err)[0] || '';
}

test('joinSession returns ok, conflict, and unauthorized', {
    tag: ['@join', '@node-settings'],
}, async ({ alicePage, bobPage }) => {
    const nodeId = await ensureOwnNode(alicePage);
    const alice = await bridge(alicePage);
    const bob = await bridge(bobPage);

    await connectNode(alicePage, nodeId);
    await alice.call('bringWorldOnline');

    const ok = await alice.call('joinSession', nodeId);
    expect(ok?.err).toBeUndefined();
    expect(ok?.ok || ok).toBeTruthy();

    await setNodeAccessMode(alicePage, 'allowlist');
    await expect.poll(async () => errorKey(await bob.call('joinSession', nodeId)), { timeout: 15_000 }).toBe('unauthorized');

    await setNodePublic(alicePage);
    const bobOk = await bob.call('joinSession', nodeId);
    expect(bobOk?.err).toBeUndefined();
    expect(bobOk?.ok || bobOk).toBeTruthy();

    await alice.call('leaveSession', nodeId);
    await bob.call('leaveSession', nodeId);
    await alice.call('flagWorldEditing');
    const conflict = await bob.call('joinSession', nodeId);
    expect(errorKey(conflict)).toBe('conflict');

    await alice.call('bringWorldOnline');
    await alicePage.locator('#otherland-btn').click();
});
