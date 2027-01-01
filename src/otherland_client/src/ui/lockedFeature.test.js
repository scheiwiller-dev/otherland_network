import { describe, expect, it } from 'vitest';
import { LOCKED_FEATURES, lockedFeatureCopy } from './lockedFeature.js';

describe('locked feature copy', () => {
    it('names the sign-in requirement for wallet', () => {
        const copy = lockedFeatureCopy('wallet-btn');
        expect(copy.title.length).toBeGreaterThan(0);
        expect(copy.message).toMatch(/Internet Identity/);
        expect(copy.message).toMatch(/payment/);
        expect(lockedFeatureCopy('request-new-canister').message).toMatch(/pay|cycles/);
        expect(lockedFeatureCopy('request-new-canister').message).toMatch(/Internet Identity/);
        expect(LOCKED_FEATURES['node-config-btn']).toBeUndefined();
        expect(LOCKED_FEATURES['settings-btn']).toBeUndefined();
    });
});
