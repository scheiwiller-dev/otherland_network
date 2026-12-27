import { describe, expect, it } from 'vitest';
import { eventKey, isTypingTarget } from './keys.js';

describe('keyboard event.key safety', () => {
    it('returns an empty key when event.key is missing or not a string', () => {
        expect(eventKey(undefined)).toBe('');
        expect(eventKey({})).toBe('');
        expect(eventKey({ key: undefined })).toBe('');
        expect(eventKey({ key: null })).toBe('');
        expect(eventKey({ key: 9 })).toBe('');
    });

    it('lowercases real keyboard keys', () => {
        expect(eventKey({ key: 'Tab' })).toBe('tab');
        expect(eventKey({ key: 'E' })).toBe('e');
        expect(eventKey({ key: '.' })).toBe('.');
    });

    it('detects typing targets without throwing', () => {
        expect(isTypingTarget(null)).toBe(false);
        expect(isTypingTarget({ tagName: 'INPUT' })).toBe(true);
        expect(isTypingTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
        expect(isTypingTarget({ tagName: 'CANVAS' })).toBe(false);
    });

    it('does not treat a missing key as a usable shortcut', () => {
        const event = { key: undefined, target: { tagName: 'CANVAS' } };
        expect(() => eventKey(event)).not.toThrow();
        expect(eventKey(event)).toBe('');
    });
});
