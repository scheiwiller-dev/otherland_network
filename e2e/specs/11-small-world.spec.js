/** Small worlds load every object at full resolution with no proxies. */

import { test, expect } from '../fixtures.js';
import {
    bridge,
    connectNode,
    ensureOwnNode,
    enterConnectedNode,
    spawnCozyRoomFromLibrary,
} from '../helpers.js';

test('small world loads every object at full resolution', {
    tag: ['@loading', '@join'],
}, async ({ alicePage }) => {
    const nodeId = await ensureOwnNode(alicePage);
    await connectNode(alicePage, nodeId);
    await spawnCozyRoomFromLibrary(alicePage);
    await alicePage.locator('#otherland-btn').click();
    await enterConnectedNode(alicePage);

    const api = await bridge(alicePage);
    await expect.poll(async () => (await api.call('loadedKhets')).filter((row) => !row.isAvatar).length, {
        timeout: 60_000,
    }).toBeGreaterThan(0);

    const loaded = (await api.call('loadedKhets')).filter((row) => !row.isAvatar);
    const khets = await api.call('khets');
    expect(loaded.length).toBe(khets.length);
    expect(loaded.every((row) => row.level === 'full' && !row.isProxy)).toBe(true);
});
