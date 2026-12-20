import { describe, expect, it, vi } from 'vitest';
import { lookupPersonLabel, personLabel } from './principalLabel.js';

describe('personLabel', () => {
    it('shows a username with the principal as secondary text', () => {
        expect(personLabel('aaaaa-aa', ['ada'])).toEqual({
            primary: 'ada',
            secondary: 'aaaaa-aa',
        });
    });

    it('shows the principal alone when no username is registered', () => {
        expect(personLabel('aaaaa-aa', [])).toEqual({
            primary: 'aaaaa-aa',
            secondary: '',
        });
    });

    it('reuses a short-TTL username lookup instead of repeating the query', async () => {
        const actor = { getUsername: vi.fn(async () => ['ada']) };
        const principal = { toText: () => 'aaaaa-aa' };
        await lookupPersonLabel(actor, principal);
        await lookupPersonLabel(actor, principal);
        expect(actor.getUsername).toHaveBeenCalledTimes(1);
    });
});
