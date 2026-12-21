import { describe, expect, it } from 'vitest';
import {
    CHAT_MAX_LENGTH,
    chronologicalHistory,
    formatChatSender,
    shouldHideChatSender,
    formatGuestName,
    messageTimeMs,
    nextUnreadCount,
    presenceDiff,
    shortenPrincipal,
    shouldCollapseChatByDefault,
    validateChatText,
} from './chatDisplay.js';

describe('chat display helpers', () => {
    it('renders canister history oldest-first', () => {
        const history = [
            { text: 'newest', timestamp: 3 },
            { text: 'middle', timestamp: 2 },
            { text: 'oldest', timestamp: 1 },
        ];
        expect(chronologicalHistory(history).map((message) => message.text)).toEqual([
            'oldest',
            'middle',
            'newest',
        ]);
    });

    it('shows usernames, own name, shortened principals, and guest labels', () => {
        const principal = 'aaaaa-aa';
        expect(formatChatSender(principal, { names: { [principal]: 'ada' } })).toBe('ada');
        expect(formatChatSender('2vxsx-fae', {
            ownPrincipal: '2vxsx-fae',
            ownUsername: 'aaron',
        })).toBe('aaron');
        expect(formatChatSender('rrkah-fqaaa-aaaaa-aaaaq-cai')).toBe(shortenPrincipal('rrkah-fqaaa-aaaaa-aaaaq-cai'));
        expect(formatChatSender('Anonymous')).toBe('Guest');
        expect(formatGuestName('peer-abc123')).toBe('Guest c123');
    });

    it('rejects empty and oversized messages', () => {
        expect(validateChatText('   ').ok).toBe(false);
        expect(validateChatText('hello').ok).toBe(true);
        expect(validateChatText('x'.repeat(CHAT_MAX_LENGTH + 1)).error).toMatch(/500/);
    });

    it('counts unread messages only while chat is hidden', () => {
        expect(nextUnreadCount(2, { chatVisible: false, incoming: true })).toBe(3);
        expect(nextUnreadCount(2, { chatVisible: true, incoming: true })).toBe(0);
    });

    it('collapses chat on narrow viewports and diffs presence', () => {
        expect(shouldCollapseChatByDefault(() => ({ matches: true }), 1200)).toBe(true);
        expect(shouldCollapseChatByDefault(() => ({ matches: false }), 800)).toBe(false);
        expect(shouldCollapseChatByDefault(null, 800)).toBe(true);
        expect(presenceDiff(['a'], ['a', 'b'])).toEqual({ joined: ['b'], left: [] });
        expect(presenceDiff(['a', 'b'], ['b'])).toEqual({ joined: [], left: ['a'] });
    });

    it('hides chat senders that the user personally blocked', () => {
        const blocked = new Set(['aaaaa-aa']);
        expect(shouldHideChatSender('aaaaa-aa', blocked)).toBe(true);
        expect(shouldHideChatSender('2vxsx-fae', blocked)).toBe(false);
    });

    it('converts Motoko nanosecond timestamps to milliseconds', () => {
        expect(messageTimeMs(1_700_000_000_000)).toBe(1_700_000_000_000);
        expect(messageTimeMs(1_700_000_000_000_000_000n)).toBe(1_700_000_000_000);
    });
});
