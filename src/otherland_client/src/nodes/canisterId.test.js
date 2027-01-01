import { describe, expect, it } from 'vitest';
import { isCanisterId } from './canisterId.js';

describe('isCanisterId', () => {
    it('accepts principal text and rejects TreeHouse or empty values', () => {
        expect(isCanisterId('aaaaa-aa')).toBe(true);
        expect(isCanisterId('TreeHouse')).toBe(false);
        expect(isCanisterId('')).toBe(false);
        expect(isCanisterId(null)).toBe(false);
        expect(isCanisterId('not a principal')).toBe(false);
    });
});
