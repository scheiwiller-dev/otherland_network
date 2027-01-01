import { describe, expect, it } from 'vitest';
import { Principal } from '@icp-sdk/core/principal';
import { AUDIT_PAGE_SIZE, auditLogRows, nextAuditOffset } from './auditLog.js';

describe('audit log helpers', () => {
    it('formats admin audit rows for the viewer', () => {
        const user = Principal.fromText('aaaaa-aa');
        const rows = auditLogRows([
            { timestamp: 1_700_000_000_000, user, action: 'claimAdmin', details: 'Initial admin claimed' },
        ]);
        expect(rows).toHaveLength(1);
        expect(rows[0].user).toBe('aaaaa-aa');
        expect(rows[0].action).toBe('claimAdmin');
        expect(rows[0].details).toBe('Initial admin claimed');
        expect(rows[0].time).toBeTruthy();
    });

    it('advances pagination only after a page is received', () => {
        expect(nextAuditOffset(0, AUDIT_PAGE_SIZE, 20)).toBe(20);
        expect(nextAuditOffset(20, AUDIT_PAGE_SIZE, 0)).toBe(20);
    });
});
