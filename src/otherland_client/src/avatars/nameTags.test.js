import { describe, expect, it } from 'vitest';
import { nearbyNameTags, whosHereSummary } from './nameTags.js';

describe('name tags and who is here', () => {
    it('keeps nearby players and drops distant ones', () => {
        const nearby = nearbyNameTags([
            { id: 'near', position: { x: 2, y: 0, z: 2 } },
            { id: 'far', position: { x: 80, y: 0, z: 0 } },
        ], { x: 0, y: 0, z: 0 }, 10);
        expect(nearby.map((player) => player.id)).toEqual(['near']);
    });

    it('summarizes who is here', () => {
        expect(whosHereSummary([])).toBe('Nobody else is here');
        expect(whosHereSummary([{ id: 'a' }])).toBe('1 person here');
        expect(whosHereSummary([{ id: 'a' }, { id: 'b' }])).toBe('2 people here');
    });
});
