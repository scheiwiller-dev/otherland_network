import { describe, expect, it } from 'vitest';
import {
    DIRECTORY_OFFLINE_STATUS,
    clearNetworkStatus,
    isDirectoryReachable,
    reportDirectoryUnavailable,
    setDirectoryReachable,
    setNetworkStatus,
} from './networkStatus.js';
import { ADMINISTRATOR_UNREACHABLE, DIRECTORY_UNREACHABLE, withTimeout } from './network.js';

describe('Directory offline status', () => {
    it('writes a calm network status and can clear it', () => {
        const el = { textContent: 'stale' };
        globalThis.document = { getElementById: (id) => (id === 'network-status' ? el : null) };

        reportDirectoryUnavailable(new Error('down'));
        expect(el.textContent).toBe(DIRECTORY_OFFLINE_STATUS);
        expect(DIRECTORY_OFFLINE_STATUS).toMatch(/TreeHouse/);
        expect(DIRECTORY_OFFLINE_STATUS).not.toMatch(/error/i);

        clearNetworkStatus();
        expect(el.textContent).toBe('');

        setNetworkStatus('Node list ready');
        expect(el.textContent).toBe('Node list ready');
    });

    it('tracks directory reachability for the registry top bar', () => {
        setDirectoryReachable(true);
        expect(isDirectoryReachable()).toBe(true);
        reportDirectoryUnavailable(new Error('down'));
        expect(isDirectoryReachable()).toBe(false);
        clearNetworkStatus();
        expect(isDirectoryReachable()).toBe(true);
    });
});

describe('withTimeout', () => {
    it('rejects a call that does not finish', async () => {
        await expect(withTimeout(new Promise(() => {}), 20, DIRECTORY_UNREACHABLE))
            .rejects.toThrow(DIRECTORY_UNREACHABLE);
        expect(ADMINISTRATOR_UNREACHABLE).toMatch(/Administrator/);
    });

    it('returns the value when the call finishes', async () => {
        await expect(withTimeout(Promise.resolve('ok'), 50, ADMINISTRATOR_UNREACHABLE)).resolves.toBe('ok');
    });
});
