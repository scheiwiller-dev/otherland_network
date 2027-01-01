import { describe, expect, it } from 'vitest';
import {
    e2eIdentityFromName,
    e2ePrincipalText,
    e2eSeedFor,
    localE2eIdentity,
    localE2eUserName,
    normalizeE2eUserName,
} from './e2eIdentity.js';

describe('localhost e2e identities', () => {
    it('accepts short alice/bob names and rejects junk', () => {
        expect(normalizeE2eUserName('Alice')).toBe('alice');
        expect(normalizeE2eUserName('bob')).toBe('bob');
        expect(normalizeE2eUserName('dir01')).toBe('dir01');
        expect(normalizeE2eUserName('')).toBe('');
        expect(normalizeE2eUserName('../etc')).toBe('');
        expect(normalizeE2eUserName('Alice Bob')).toBe('');
    });

    it('ignores e2eUser off localhost', () => {
        expect(localE2eUserName({
            hostname: 'otherland.network',
            search: '?e2eUser=alice',
        })).toBe('');
        expect(localE2eIdentity({
            hostname: 'otherland.network',
            search: '?e2eUser=alice',
        })).toBeNull();
    });

    it('builds a stable principal for the same local name', () => {
        expect(localE2eUserName({
            hostname: 'otherland_client.local.localhost',
            search: '?e2e=1&e2eUser=alice',
        })).toBe('alice');
        const first = e2ePrincipalText('alice');
        const second = e2eIdentityFromName('alice').getPrincipal().toText();
        expect(first).toBe(second);
        expect(first).not.toBe(e2ePrincipalText('bob'));
        expect(e2eSeedFor('alice')).toHaveLength(32);
        expect(Array.from(e2eSeedFor('alice'))).toEqual(Array.from(e2eSeedFor('alice')));
    });
});
