import { describe, expect, it } from 'vitest';
import {
    AWAY_WINDOW_MS,
    HEARTBEAT_INTERVAL_MS,
    ONLINE_WINDOW_MS,
    candidStatusKey,
    lastSeenToMs,
    presenceBadgeLabel,
    presenceStatusFromLastSeen,
} from './friendsPresence.js';

describe('friends presence helpers', () => {
    it('uses a conservative heartbeat interval', () => {
        expect(HEARTBEAT_INTERVAL_MS).toBeGreaterThanOrEqual(60_000);
        expect(HEARTBEAT_INTERVAL_MS).toBeLessThanOrEqual(90_000);
    });

    it('classifies online, away, and offline from last-seen timestamps', () => {
        const now = 1_000_000;
        expect(presenceStatusFromLastSeen(0, now)).toBe('offline');
        expect(presenceStatusFromLastSeen(now - 30_000, now)).toBe('online');
        expect(presenceStatusFromLastSeen(now - ONLINE_WINDOW_MS - 1, now)).toBe('away');
        expect(presenceStatusFromLastSeen(now - AWAY_WINDOW_MS - 1, now)).toBe('offline');
    });

    it('reads Candid status variants and nanosecond timestamps', () => {
        expect(candidStatusKey({ online: null })).toBe('online');
        expect(candidStatusKey({ away: null })).toBe('away');
        expect(presenceBadgeLabel({ offline: null })).toBe('Offline');
        expect(lastSeenToMs(1_700_000_000_000_000_000n)).toBe(1_700_000_000_000);
    });
});
