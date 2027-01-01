/** Network Nodes directory: 20 per page, cycle balance only on the caller's own row. */

import { test, expect } from '../fixtures.js';
import { bridge, ensureOwnNode } from '../helpers.js';

test('directory paginates at 20 and shows cycles only on the owner row', {
    tag: ['@directory'],
}, async ({ alicePage }) => {
    const ownId = await ensureOwnNode(alicePage);
    const api = await bridge(alicePage);
    const page = await api.call('listNodes', 0, 20);
    expect(Array.isArray(page.items)).toBe(true);
    expect(page.items.length).toBeLessThanOrEqual(20);
    expect(Number(page.total)).toBeGreaterThanOrEqual(page.items.length);

    await alicePage.locator('#otherland-btn').click();
    await alicePage.locator('#refresh-node-list-btn').click();
    const rows = alicePage.locator('#node-table tr[data-canister-id]');
    await expect(rows.first()).toBeVisible();
    expect(await rows.count()).toBeLessThanOrEqual(20);

    if (Number(page.total) > 20) {
        await expect(alicePage.locator('#node-pagination')).toBeVisible();
        await expect(alicePage.locator('#node-pagination')).toContainText(/Page 1 of/);
    }

    const ownRow = alicePage.locator(`#node-table tr[data-canister-id="${ownId}"]`);
    if (await ownRow.count()) {
        const cycles = await ownRow.locator('td').nth(2).textContent();
        expect(cycles || '').not.toMatch(/^—$/);
        expect(cycles || '').toMatch(/M/);
    }

    const other = alicePage.locator('#node-table tr[data-canister-id]').filter({ hasNot: alicePage.locator('.owner-badge, .is-owner') });
    const count = await alicePage.locator('#node-table tr[data-canister-id]').count();
    for (let i = 0; i < count; i += 1) {
        const row = alicePage.locator('#node-table tr[data-canister-id]').nth(i);
        const id = await row.getAttribute('data-canister-id');
        const cycles = ((await row.locator('td').nth(2).textContent()) || '').trim();
        if (id === ownId) {
            expect(cycles).not.toBe('—');
        } else {
            expect(cycles).toBe('—');
        }
    }
    expect(other).toBeTruthy();
});
