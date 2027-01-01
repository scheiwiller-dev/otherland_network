import { describe, expect, it } from 'vitest';
import {
    behaviorChangesWorld,
    normalizeBehavior,
    serializeBehaviorList,
} from './definition.js';

describe('object behavior metadata', () => {
    it('normalizes door, switch, and info sign fields', () => {
        const door = normalizeBehavior({ khetId: 'door-1', type: 'door', doorMotion: 'slide', autoCloseMs: 2500 });
        expect(door.doorMotion).toBe('slide');
        expect(door.autoCloseMs).toBe(2500);
        const sign = normalizeBehavior({ khetId: 'sign-1', type: 'info_sign', title: 'Welcome', text: 'Look around' });
        expect(sign.title).toBe('Welcome');
        expect(behaviorChangesWorld('info_sign')).toBe(false);
        expect(behaviorChangesWorld('light_switch')).toBe(true);
    });

    it('drops empty and duplicate khet behaviors', () => {
        const list = serializeBehaviorList([
            { khetId: 'a', type: 'seat' },
            { khetId: 'a', type: 'door' },
            { khetId: '', type: 'door' },
            { khetId: 'b', type: 'none' },
        ]);
        expect(list).toHaveLength(1);
        expect(list[0].type).toBe('seat');
    });
});
