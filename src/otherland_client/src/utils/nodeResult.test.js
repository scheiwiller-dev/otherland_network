import { describe, expect, it } from 'vitest';
import {
    isPermanentNodeError,
    nodeErrorKey,
    nodeErrorMessage,
    unwrapNodeResult,
} from './nodeResult.js';

describe('typed node Results', () => {
    it('unwraps ok values and throws permanent domain errors', () => {
        expect(unwrapNodeResult({ ok: 'joined' })).toBe('joined');
        expect(() => unwrapNodeResult({ err: { unauthorized: null } })).toThrow(/not allowed/);
        try {
            unwrapNodeResult({ err: { invalidInput: null } });
        } catch (error) {
            expect(error.permanent).toBe(true);
            expect(error.nodeError).toEqual({ invalidInput: null });
        }
    });

    it('maps typed variants to user-facing copy', () => {
        expect(nodeErrorKey({ limitReached: null })).toBe('limitReached');
        expect(nodeErrorMessage({ notFound: null })).toMatch(/not found/i);
        expect(nodeErrorMessage({ internal: 'disk full' })).toBe('disk full');
        expect(isPermanentNodeError({ unauthorized: null })).toBe(true);
        expect(isPermanentNodeError({ conflict: null })).toBe(false);
        expect(isPermanentNodeError({ internal: 'busy' })).toBe(false);
        expect(nodeErrorKey(Object.assign(new Error('Unauthorized'), { result: { err: 'Unauthorized' } }))).toBe('');
    });
});
