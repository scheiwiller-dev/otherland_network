import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('maintenance modal buttons', () => {
    it('lays Cancel and Start Maintenance Countdown in one horizontal row', () => {
        const css = readFileSync(new URL('../styles/_modals.scss', import.meta.url), 'utf8');
        const block = css.slice(css.indexOf('&.is-maintenance #app-dialog-actions'));
        expect(block).toMatch(/flex-direction:\s*row/);
        expect(block).toMatch(/gap:\s*10px/);
        expect(block).toMatch(/justify-content:\s*flex-end/);
        expect(block).toMatch(/flex-wrap:\s*nowrap/);
    });
});
