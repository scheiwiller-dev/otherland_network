import { describe, expect, it } from 'vitest';
import { iiDerivationOriginFromEnv } from '../vite.config.js';

describe('Internet Identity derivation origin', () => {
    it('omits a custom origin unless ICP_II_DERIVATION_ORIGIN is set', () => {
        expect(iiDerivationOriginFromEnv({})).toBe('');
        expect(iiDerivationOriginFromEnv({ ICP_II_DERIVATION_ORIGIN: '   ' })).toBe('');
        expect(iiDerivationOriginFromEnv({
            ICP_II_DERIVATION_ORIGIN: 'https://otherland.example',
        })).toBe('https://otherland.example');
    });
});
