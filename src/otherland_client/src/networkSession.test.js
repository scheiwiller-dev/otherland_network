import { describe, expect, it } from 'vitest';
import { isNetworkNodeType } from './networkSession.js';

describe('network session helpers', () => {
    it('treats owned and visited canister nodes as network sessions', () => {
        expect(isNetworkNodeType(2)).toBe(true);
        expect(isNetworkNodeType(3)).toBe(true);
        expect(isNetworkNodeType(0)).toBe(false);
        expect(isNetworkNodeType(1)).toBe(false);
    });
});
