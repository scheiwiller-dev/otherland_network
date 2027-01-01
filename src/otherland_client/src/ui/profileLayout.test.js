import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const avatars = readFileSync(new URL('../styles/_avatars.scss', import.meta.url), 'utf8');
const nodes = readFileSync(new URL('../styles/_nodes.scss', import.meta.url), 'utf8');

describe('live-testing layout polish', () => {
    it('centers Connect buttons and unifies Network Nodes actions', () => {
        expect(nodes).toMatch(/justify-content:\s*center/);
        expect(html).toContain('id="nodes-directory-select"');
        expect(html).toContain('id="refresh-node-list-btn"');
        expect(html).toContain('id="node-filter-btn"');
        expect(html.indexOf('id="node-buttons"')).toBeLessThan(html.indexOf('id="nodes-directory-select"'));
    });

    it('shows Add User and Block User inputs from the start', () => {
        expect(html).toContain('Add User');
        expect(html).toContain('Block User');
        expect(html).toContain('id="add-friend-row"');
        expect(html).not.toContain('id="add-friend-btn"');
        expect(html).not.toContain('Play with friends');
        expect(html).toContain('id="friends-filter-btn"');
        expect(html).toContain('id="friends-pagination"');
        expect(html.indexOf('id="treehouse-filter-btn"')).toBeGreaterThan(html.indexOf('id="treehouse-buttons"'));
        expect(html.indexOf('id="treehouse-filter-btn"')).toBeLessThan(html.indexOf('id="treehouse-list"'));
        expect(html).toContain('id="invitation-link" class="hidden"');
    });

    it('renders Custom Avatars as a normal Profile section', () => {
        expect(html).toContain('profile-avatar-section');
        expect(html).not.toContain('profile-avatar-panel');
        expect(avatars).toMatch(/\.profile-avatar-section/);
    });
});
