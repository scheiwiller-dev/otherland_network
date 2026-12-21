import { describe, expect, it } from 'vitest';
import {
    GRACE_MINUTES,
    formatCountdown,
    graceMs,
    liveJoinAllowed,
    liveJoinBlockMessage,
    normalizeLifecycle,
    remainingMs,
    settleLifecycle,
} from './worldLifecycle.js';

describe('world lifecycle', () => {
    it('exposes the six grace-period choices', () => {
        expect(GRACE_MINUTES).toEqual([1, 2, 5, 15, 30, 60]);
        expect(graceMs(5)).toBe(5 * 60 * 1000);
        expect(graceMs(3)).toBe(0);
    });

    it('blocks live joins while ejecting or editing', () => {
        expect(liveJoinAllowed({ phase: 'live', ejectAt: 0 })).toBe(true);
        expect(liveJoinAllowed({ phase: 'ejecting', ejectAt: Date.now() + 60_000 })).toBe(false);
        expect(liveJoinAllowed({ phase: 'editing', ejectAt: 0 })).toBe(false);
        expect(liveJoinBlockMessage({ phase: 'editing' })).toMatch(/Editing \/ Maintenance/);
    });

    it('settles ejecting worlds when the timer ends or the last visitor leaves', () => {
        const now = 1_000_000;
        const ejecting = { phase: 'ejecting', ejectAt: now + 5_000 };
        expect(settleLifecycle(ejecting, { now, liveCount: 2 }).phase).toBe('ejecting');
        expect(settleLifecycle(ejecting, { now: now + 5_000, liveCount: 2 }).phase).toBe('editing');
        expect(settleLifecycle(ejecting, { now, liveCount: 0 }).phase).toBe('editing');
        expect(remainingMs(ejecting, now)).toBe(5_000);
        expect(formatCountdown(65_000)).toBe('1:05');
        expect(normalizeLifecycle({ phase: { editing: null }, ejectAt: 0 }).phase).toBe('editing');
    });
});
