import { describe, expect, it } from 'vitest';
import {
    isPermanentNodeError,
    joinSessionErrorMessage,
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

    it('maps join failures to the matching node error instead of a blanket ban', () => {
        const limit = Object.assign(new Error('limit'), { nodeError: { limitReached: null }, permanent: true });
        const missing = Object.assign(new Error('missing'), { nodeError: { notFound: null }, permanent: true });
        const invalid = Object.assign(new Error('invalid'), { nodeError: { invalidInput: null }, permanent: true });
        const banned = Object.assign(new Error('denied'), { nodeError: { unauthorized: null }, permanent: true });
        expect(joinSessionErrorMessage(limit)).toMatch(/full/i);
        expect(joinSessionErrorMessage(missing)).toMatch(/not found/i);
        expect(joinSessionErrorMessage(invalid)).toMatch(/rejected the join/i);
        expect(joinSessionErrorMessage(banned)).toMatch(/banned or no longer have access/i);
        expect(joinSessionErrorMessage(new Error('Failed to fetch'))).toMatch(/connection/i);
    });
});
