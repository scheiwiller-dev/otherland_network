import { describe, expect, it } from 'vitest';
import {
    canApplyEditDelta,
    canJoinEditSession,
    canPublishLive,
    claimObjectLock,
    releasePeerLocks,
} from './cobuild.js';

describe('co-build rules', () => {
    it('lets builders join only while the world is editing', () => {
        expect(canJoinEditSession({ nodeType: 3, role: 'builder', phase: 'editing' })).toBe(true);
        expect(canJoinEditSession({ nodeType: 3, role: 'builder', phase: 'live' })).toBe(false);
        expect(canJoinEditSession({ nodeType: 3, role: 'user', phase: 'editing' })).toBe(false);
        expect(canJoinEditSession({ nodeType: 3, role: 'guest', phase: 'editing' })).toBe(false);
    });

    it('keeps publish rights with owner and admin', () => {
        expect(canApplyEditDelta('builder')).toBe(true);
        expect(canApplyEditDelta('guest')).toBe(false);
        expect(canPublishLive('admin', 3)).toBe(true);
        expect(canPublishLive('builder', 3)).toBe(false);
    });

    it('soft-locks an object until that builder leaves', () => {
        let locks = claimObjectLock({}, 'door', { id: 'a', name: 'Ada' });
        locks = claimObjectLock(locks, 'door', { id: 'b', name: 'Bea' });
        expect(locks.door.peerId).toBe('a');
        locks = releasePeerLocks(locks, 'a');
        expect(locks.door).toBeUndefined();
    });
});
