import { describe, expect, it } from 'vitest';
import { shouldInstallE2eBridge } from './bridge.js';

describe('e2e bridge gate', () => {
    it('stays off outside the local replica hosts', () => {
        expect(shouldInstallE2eBridge({
            hostname: 'otherland.network',
            search: '?e2e=1&e2eUser=alice',
        })).toBe(false);
    });

    it('turns on for local e2e query flags', () => {
        expect(shouldInstallE2eBridge({
            hostname: 'otherland_client.local.localhost',
            search: '?e2eUser=alice',
        })).toBe(true);
        expect(shouldInstallE2eBridge({
            hostname: '127.0.0.1',
            search: '?e2e=1',
        })).toBe(true);
        expect(shouldInstallE2eBridge({
            hostname: 'localhost',
            search: '',
        })).toBe(false);
    });
});
