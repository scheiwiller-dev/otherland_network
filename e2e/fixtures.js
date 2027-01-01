/** Playwright fixtures: two signed-in users and a global console/page-error guard. */

import { test as base, expect } from '@playwright/test';
import { leaveNodeSessions, signIn, USERS } from './helpers.js';

async function releasePage(page) {
    try {
        await Promise.race([
            leaveNodeSessions(page),
            new Promise((_, reject) => {
                setTimeout(() => reject(new Error('e2e session cleanup timed out')), 20_000);
            }),
        ]);
    } catch {
        // Teardown should not hide the original test failure.
    }
}

const ALLOWED_CONSOLE = [
    /\/\.well-known\/ii-derivation-origin/i,
];

function isAllowedConsole(text) {
    return ALLOWED_CONSOLE.some((pattern) => pattern.test(text));
}

export function attachErrorGuard(page) {
    const failures = [];
    page.on('pageerror', (error) => {
        failures.push(`pageerror: ${error?.message || error}`);
    });
    page.on('console', (message) => {
        if (message.type() !== 'error') return;
        const text = message.text();
        const url = message.location()?.url || '';
        if (isAllowedConsole(text) || isAllowedConsole(url)) return;
        failures.push(`console: ${text}${url ? ` (${url})` : ''}`);
    });
    return failures;
}

export const test = base.extend({
    page: async ({ page }, use) => {
        const failures = attachErrorGuard(page);
        await use(page);
        await releasePage(page);
        expect(failures, failures.join('\n')).toEqual([]);
    },
    alicePage: async ({ browser }, use) => {
        const context = await browser.newContext();
        const page = await context.newPage();
        const failures = attachErrorGuard(page);
        try {
            await signIn(page, USERS.alice);
            await use(page);
            await releasePage(page);
            expect(failures, failures.join('\n')).toEqual([]);
        } finally {
            await context.close();
        }
    },
    bobPage: async ({ browser }, use) => {
        const context = await browser.newContext();
        const page = await context.newPage();
        const failures = attachErrorGuard(page);
        try {
            await signIn(page, USERS.bob);
            await use(page);
            await releasePage(page);
            expect(failures, failures.join('\n')).toEqual([]);
        } finally {
            await context.close();
        }
    },
});

export { expect };
