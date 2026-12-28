import { describe, expect, it, vi } from 'vitest';
import {
    backoffMs,
    errorMessage,
    isCanisterErr,
    isPermanentError,
    withCanisterRetry,
    withRetry,
} from './retry.js';

describe('retry classification', () => {
    it('treats auth, permission, and validation failures as permanent', () => {
        expect(isPermanentError(new Error('Unauthorized'))).toBe(true);
        expect(isPermanentError({ err: 'Invalid khet id' })).toBe(true);
        expect(isPermanentError('banned')).toBe(true);
        expect(isPermanentError({ err: { unauthorized: null } })).toBe(true);
        expect(isPermanentError({ err: { limitReached: null } })).toBe(true);
        expect(isPermanentError({ err: { notFound: null } })).toBe(true);
        expect(isPermanentError({ err: { invalidInput: null } })).toBe(true);
        expect(isPermanentError({ err: { conflict: null } })).toBe(false);
        expect(isPermanentError(Object.assign(new Error('nope'), { permanent: true }))).toBe(true);
    });

    it('retries rate limits, timeouts, and transport failures', () => {
        expect(isPermanentError(new Error('Rate limited'))).toBe(false);
        expect(isPermanentError(new Error('Timed out waiting for replica'))).toBe(false);
        expect(isPermanentError(new Error('Failed to fetch'))).toBe(false);
        expect(isPermanentError(new Error('Administrator is unreachable'))).toBe(false);
    });

    it('reads messages from Error, Result, and string values', () => {
        expect(errorMessage(new Error('boom'))).toBe('boom');
        expect(errorMessage({ err: 'Unauthorized' })).toBe('Unauthorized');
        expect(errorMessage('plain')).toBe('plain');
        expect(isCanisterErr({ err: 'nope' })).toBe(true);
        expect(isCanisterErr({ ok: null })).toBe(false);
    });
});

describe('withRetry', () => {
    it('returns on the first success without sleeping', async () => {
        const sleep = vi.fn(async () => {});
        const fn = vi.fn(async () => 'ok');
        await expect(withRetry(fn, { sleep })).resolves.toBe('ok');
        expect(fn).toHaveBeenCalledTimes(1);
        expect(sleep).not.toHaveBeenCalled();
    });

    it('retries transient failures with bounded backoff', async () => {
        const sleep = vi.fn(async () => {});
        const fn = vi.fn()
            .mockRejectedValueOnce(new Error('Failed to fetch'))
            .mockRejectedValueOnce(new Error('timeout'))
            .mockResolvedValueOnce('recovered');
        await expect(withRetry(fn, { attempts: 4, sleep, baseMs: 10, maxMs: 40 })).resolves.toBe('recovered');
        expect(fn).toHaveBeenCalledTimes(3);
        expect(sleep).toHaveBeenCalledTimes(2);
        expect(sleep.mock.calls[0][0]).toBe(10);
        expect(sleep.mock.calls[1][0]).toBe(20);
    });

    it('does not retry permanent errors', async () => {
        const sleep = vi.fn(async () => {});
        const fn = vi.fn(async () => {
            throw new Error('Unauthorized');
        });
        await expect(withRetry(fn, { attempts: 4, sleep })).rejects.toThrow('Unauthorized');
        expect(fn).toHaveBeenCalledTimes(1);
        expect(sleep).not.toHaveBeenCalled();
    });

    it('stops after the attempt budget and never loops forever', async () => {
        const sleep = vi.fn(async () => {});
        const fn = vi.fn(async () => {
            throw new Error('network down');
        });
        await expect(withRetry(fn, { attempts: 3, sleep })).rejects.toThrow('network down');
        expect(fn).toHaveBeenCalledTimes(3);
        expect(sleep).toHaveBeenCalledTimes(2);
    });

    it('caps backoff at maxMs', () => {
        expect(backoffMs(0, { baseMs: 250, maxMs: 4000, factor: 2 })).toBe(250);
        expect(backoffMs(8, { baseMs: 250, maxMs: 4000, factor: 2 })).toBe(4000);
    });
});

describe('withCanisterRetry', () => {
    it('retries a transient Result err and then succeeds', async () => {
        const sleep = vi.fn(async () => {});
        const fn = vi.fn()
            .mockResolvedValueOnce({ err: 'Rate limited' })
            .mockResolvedValueOnce({ ok: null });
        await expect(withCanisterRetry(fn, { attempts: 3, sleep })).resolves.toEqual({ ok: null });
        expect(fn).toHaveBeenCalledTimes(2);
    });

    it('does not retry Unauthorized canister results', async () => {
        const sleep = vi.fn(async () => {});
        const fn = vi.fn(async () => ({ err: 'Unauthorized' }));
        await expect(withCanisterRetry(fn, { attempts: 4, sleep })).rejects.toThrow('Unauthorized');
        expect(fn).toHaveBeenCalledTimes(1);
    });
});
