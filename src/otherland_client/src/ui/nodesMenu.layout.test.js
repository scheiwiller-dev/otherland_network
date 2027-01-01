import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('nodes tab action row layout', () => {
    it('wraps the Nodes action row so it stays usable at desktop and mobile widths', () => {
        const css = readFileSync(new URL('../styles/_nodes.scss', import.meta.url), 'utf8');
        const block = css.slice(
            css.indexOf('#treehouse-buttons,'),
            css.indexOf('button.is-filter-active'),
        );
        expect(block).toMatch(/#node-buttons/);
        expect(block).toMatch(/flex-wrap:\s*wrap/);
        expect(block).not.toMatch(/flex-wrap:\s*nowrap/);
    });
});
