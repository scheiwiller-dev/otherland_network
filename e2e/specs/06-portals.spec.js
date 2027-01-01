/** Public node portals are readable before join; private node portals stay hidden. */

import { test, expect } from '../fixtures.js';
import {
    bridge,
    connectNode,
    ensureOwnNode,
    addPortalInEditor,
    exitEditor,
    openEditor,
    setNodeAccessMode,
    setNodePublic,
} from '../helpers.js';

test('portal reads follow public vs private node access', {
    tag: ['@portals', '@node-settings', '@editor'],
}, async ({ alicePage, bobPage }) => {
    const nodeId = await ensureOwnNode(alicePage);
    await connectNode(alicePage, nodeId);
    await openEditor(alicePage);
    await addPortalInEditor(alicePage);
    const alice = await bridge(alicePage);
    await expect.poll(async () => (await alice.call('portals')).length).toBeGreaterThan(0);
    await exitEditor(alicePage);

    await setNodePublic(alicePage);
    const bob = await bridge(bobPage);
    const publicPortals = await bob.call('getPortals', nodeId);
    expect(publicPortals.length).toBeGreaterThan(0);

    await setNodeAccessMode(alicePage, 'allowlist');
    await bob.call('leaveSession', nodeId);
    await expect.poll(async () => (await bob.call('getPortals', nodeId)).length, { timeout: 15_000 }).toBe(0);

    await setNodePublic(alicePage);
});
