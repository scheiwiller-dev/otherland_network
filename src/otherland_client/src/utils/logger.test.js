import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLogger, getLogLevel } from './logger.js';

describe('structured logger', () => {
    const originalWindow = globalThis.window;
    const originalStorage = globalThis.localStorage;

    beforeEach(() => {
        vi.spyOn(console, 'debug').mockImplementation(() => {});
        vi.spyOn(console, 'info').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
        delete globalThis.window;
        delete globalThis.localStorage;
    });

    afterEach(() => {
        vi.restoreAllMocks();
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
        if (originalStorage === undefined) delete globalThis.localStorage;
        else globalThis.localStorage = originalStorage;
    });

    it('defaults to info in Vite dev and stays safe without window or localStorage', () => {
        expect(getLogLevel()).toBe(import.meta.env?.DEV ? 'info' : 'warn');
        const log = createLogger('test');
        log.debug('hidden');
        log.info('visible');
        expect(console.debug).not.toHaveBeenCalled();
        if (import.meta.env?.DEV) {
            expect(console.info).toHaveBeenCalledWith('[test]', 'visible');
        } else {
            expect(console.info).not.toHaveBeenCalled();
        }
    });

    it('honors localStorage and lets the URL query override it', () => {
        globalThis.localStorage = {
            getItem(key) { return key === 'otherland:logLevel' ? 'error' : null; },
        };
        expect(getLogLevel()).toBe('error');

        globalThis.window = { location: { search: '?logLevel=debug' } };
        expect(getLogLevel()).toBe('debug');

        const log = createLogger('peer');
        log.debug('chunk');
        log.error('failed');
        expect(console.debug).toHaveBeenCalledWith('[peer]', 'chunk');
        expect(console.error).toHaveBeenCalledWith('[peer]', 'failed');
    });

    it('drops every method when the level is silent', () => {
        globalThis.localStorage = {
            getItem() { return 'silent'; },
        };
        const log = createLogger('quiet');
        log.debug('a');
        log.info('b');
        log.warn('c');
        log.error('d');
        expect(console.debug).not.toHaveBeenCalled();
        expect(console.info).not.toHaveBeenCalled();
        expect(console.warn).not.toHaveBeenCalled();
        expect(console.error).not.toHaveBeenCalled();
    });
});
