import { describe, expect, it, vi } from 'vitest';
import { InteractionEventBus, MAX_EVENT_HOP_DEPTH } from './eventBus.js';

describe('interaction event bus', () => {
    it('delivers emit events to khet and wildcard subscribers and unsubscribes cleanly', () => {
        const bus = new InteractionEventBus();
        const lamp = vi.fn();
        const any = vi.fn();
        const stopLamp = bus.onEvent('lamp-1', lamp);
        bus.onEvent('*', any);
        const result = bus.emit({
            sourceKhetId: 'switch-1',
            targetKhetId: 'lamp-1',
            event: 'toggle_emissive',
            payload: { on: true },
        });
        expect(result.ok).toBe(true);
        expect(lamp).toHaveBeenCalledTimes(1);
        expect(any).toHaveBeenCalledTimes(1);
        expect(lamp.mock.calls[0][0]).toMatchObject({
            sourceKhetId: 'switch-1',
            targetKhetId: 'lamp-1',
            event: 'toggle_emissive',
            fromRemote: false,
        });
        stopLamp();
        bus.emit({ targetKhetId: 'lamp-1', event: 'toggle_emissive' });
        expect(lamp).toHaveBeenCalledTimes(1);
        expect(any).toHaveBeenCalledTimes(2);
    });

    it('stops recursive emit loops at the hop-depth guard', () => {
        const bus = new InteractionEventBus({ maxHopDepth: MAX_EVENT_HOP_DEPTH });
        let hops = 0;
        bus.onEvent('a', (event) => {
            hops += 1;
            bus.emit({
                sourceKhetId: 'a',
                targetKhetId: 'b',
                event: 'ping',
                hopDepth: event.hopDepth,
            });
        });
        bus.onEvent('b', (event) => {
            hops += 1;
            bus.emit({
                sourceKhetId: 'b',
                targetKhetId: 'a',
                event: 'pong',
                hopDepth: event.hopDepth,
            });
        });
        const first = bus.emit({ sourceKhetId: 'a', targetKhetId: 'a', event: 'ping' });
        expect(first.ok).toBe(true);
        expect(hops).toBe(MAX_EVENT_HOP_DEPTH);
        const blocked = bus.emit({
            sourceKhetId: 'a',
            targetKhetId: 'b',
            event: 'ping',
            hopDepth: MAX_EVENT_HOP_DEPTH,
        });
        expect(blocked).toMatchObject({ ok: false, dropped: true, reason: 'hop' });
    });

    it('drops duplicate event ids so PeerJS relays cannot echo', () => {
        const bus = new InteractionEventBus();
        const handler = vi.fn();
        bus.onEvent('*', handler);
        bus.emit({ event: 'custom', eventId: 'ie-1', fromRemote: true });
        const second = bus.emit({ event: 'custom', eventId: 'ie-1', fromRemote: true });
        expect(handler).toHaveBeenCalledTimes(1);
        expect(second.reason).toBe('duplicate');
    });
});
