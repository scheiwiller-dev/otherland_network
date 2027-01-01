import { describe, expect, it } from 'vitest';
import { Principal } from '@icp-sdk/core/principal';
import {
    blockConfirmMessage,
    formatNodeStatus,
    parseCycleAmount,
    parsePrincipalInput,
    registeredUserRows,
    setAdminConfirmMessage,
    topUpConfirmMessage,
} from './adminDirectory.js';

describe('admin directory helpers', () => {
    it('parses principals and cycle amounts', () => {
        expect(parsePrincipalInput('').ok).toBe(false);
        expect(parsePrincipalInput('not a principal').ok).toBe(false);
        expect(parsePrincipalInput('aaaaa-aa').ok).toBe(true);
        expect(parseCycleAmount('0').ok).toBe(false);
        expect(parseCycleAmount('12.5').ok).toBe(false);
        expect(parseCycleAmount('2500').amount).toBe(2500n);
    });

    it('formats registered users and node status', () => {
        const user = Principal.fromText('aaaaa-aa');
        const node = Principal.fromText('2vxsx-fae');
        expect(registeredUserRows([[user, node]])).toEqual([{ user: 'aaaaa-aa', node: '2vxsx-fae' }]);
        expect(formatNodeStatus(null)).toMatch(/No node/);
        expect(formatNodeStatus({ canisterId: node, isPublic: true, cycles: 9n })).toMatch(/Public/);
    });

    it('writes confirmation copy for consequential admin actions', () => {
        expect(topUpConfirmMessage('aaaaa-aa', 10n)).toMatch(/10 cycles/);
        expect(blockConfirmMessage('aaaaa-aa', true)).toMatch(/Block/);
        expect(blockConfirmMessage('aaaaa-aa', false)).toMatch(/Unblock/);
        expect(setAdminConfirmMessage('aaaaa-aa')).toMatch(/admin rights/);
    });
});
