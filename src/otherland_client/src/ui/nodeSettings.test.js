import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('node settings upgrade controls', () => {
    it('exposes Upgrade Node and an Auto-upgrade toggle in Node Settings', () => {
        const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
        const panel = html.slice(html.indexOf('id="node-upgrade-panel"'), html.indexOf('<!-- Library -->'));
        expect(panel).toMatch(/id="node-upgrade-btn"/);
        expect(panel).toMatch(/Upgrade Node/);
        expect(panel).toMatch(/id="node-auto-upgrade-toggle"/);
        expect(panel).toMatch(/Auto-upgrade/);
        expect(panel).toMatch(/id="node-upgrade-status"/);
    });

    it('wires owner-only upgrade actions through Administrator', () => {
        const source = readFileSync(new URL('./nodeSettings.js', import.meta.url), 'utf8');
        expect(source).toMatch(/upgradeNode/);
        expect(source).toMatch(/setNodeAutoUpgrade/);
        expect(source).toMatch(/getNodeAutoUpgrade/);
        expect(source).toMatch(/showTopBarNotice\('Node upgraded.'\)/);
        expect(source).toMatch(/showTopBarError/);
        expect(source).not.toMatch(/\balert\(/);
    });
});
