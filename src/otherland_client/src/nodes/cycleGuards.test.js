import { describe, expect, it, vi } from 'vitest';
import {
    createTtlCache,
    positionsClose,
    shouldAnnouncePeer,
    shouldRunBackgroundCanisterWork,
    shouldSendPositionUpdate,
    tabIsVisible,
} from './cycleGuards.js';

describe('cycle guards', () => {
    it('treats a hidden tab as inactive for background canister work', () => {
        expect(tabIsVisible({ visibilityState: 'hidden' })).toBe(false);
        expect(tabIsVisible({ visibilityState: 'visible' })).toBe(true);
        expect(shouldRunBackgroundCanisterWork({
            signedIn: true,
            inNetworkNode: true,
            visible: false,
        })).toBe(false);
        expect(shouldRunBackgroundCanisterWork({
            signedIn: false,
            inNetworkNode: true,
            visible: true,
        })).toBe(false);
        expect(shouldRunBackgroundCanisterWork({
            signedIn: true,
            inNetworkNode: true,
            visible: true,
        })).toBe(true);
    });

    it('skips identical standing-still coordinates and keepalives when alone', () => {
        const lastSent = { x: 1, y: 2, z: 3 };
        expect(positionsClose(lastSent, { x: 1.001, y: 2, z: 3 })).toBe(true);
        expect(shouldSendPositionUpdate({
            visible: true,
            inNetworkNode: true,
            othersPresent: false,
            lastSent,
            next: lastSent,
            lastSentAt: 1_000,
            now: 40_000,
        })).toBe(false);
        expect(shouldSendPositionUpdate({
            visible: true,
            inNetworkNode: true,
            othersPresent: true,
            lastSent,
            next: lastSent,
            lastSentAt: 1_000,
            now: 40_000,
        })).toBe(true);
        expect(shouldSendPositionUpdate({
            visible: true,
            inNetworkNode: true,
            othersPresent: false,
            lastSent,
            next: { x: 4, y: 2, z: 3 },
            lastSentAt: 1_000,
            now: 2_000,
        })).toBe(true);
        expect(shouldSendPositionUpdate({
            visible: false,
            inNetworkNode: true,
            othersPresent: true,
            lastSent,
            next: { x: 9, y: 2, z: 3 },
        })).toBe(false);
    });

    it('does not re-announce a PeerJS id that is already connected', () => {
        expect(shouldAnnouncePeer({ connected: true, lastAnnouncedAt: 0, now: 20_000 })).toBe(false);
        expect(shouldAnnouncePeer({ connected: false, lastAnnouncedAt: 0, now: 1 })).toBe(true);
        expect(shouldAnnouncePeer({ connected: false, lastAnnouncedAt: 1_000, now: 5_000 })).toBe(false);
        expect(shouldAnnouncePeer({ connected: false, lastAnnouncedAt: 1_000, now: 20_000 })).toBe(true);
    });

    it('deduplicates in-flight cache loads and expires after the TTL', async () => {
        const cache = createTtlCache(50);
        const loader = vi.fn(async () => ['node']);
        const [first, second] = await Promise.all([cache.load(loader), cache.load(loader)]);
        expect(first).toEqual(['node']);
        expect(second).toEqual(['node']);
        expect(loader).toHaveBeenCalledTimes(1);
        expect(cache.get()).toEqual(['node']);
        cache.invalidate();
        expect(cache.get()).toBeUndefined();
    });
});
