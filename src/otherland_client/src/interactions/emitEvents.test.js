import { describe, expect, it } from 'vitest';
import { customEmitEventName, emitEventKind } from './emitEvents.js';

describe('emit event kind helpers', () => {
    it('keeps Custom Event selectable before a name is typed', () => {
        expect(emitEventKind('')).toBe('custom');
        expect(emitEventKind('custom')).toBe('custom');
        expect(emitEventKind('party_mode')).toBe('custom');
        expect(emitEventKind('toggle_emissive')).toBe('toggle_emissive');
        expect(customEmitEventName('custom')).toBe('');
        expect(customEmitEventName('party_mode')).toBe('party_mode');
    });
});
