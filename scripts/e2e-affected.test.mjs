/** Unit tests for selective Playwright E2E tag selection. */

import assert from 'node:assert/strict';
import test from 'node:test';
import { loadAffectedMap, matchesGlob, selectE2e } from './e2e-affected.mjs';

const map = loadAffectedMap();

test('docs-only changes run smoke', () => {
    const selection = selectE2e(['README.md', 'docs/open-directory.md', 'AGENTS.md'], map);
    assert.equal(selection.mode, 'smoke');
    assert.equal(selection.grep, '@smoke');
});

test('empty change list runs smoke', () => {
    const selection = selectE2e([], map);
    assert.equal(selection.mode, 'smoke');
    assert.equal(selection.grep, '@smoke');
});

test('landing page changes stay smoke-only', () => {
    const selection = selectE2e(['src/landing_page/index.html'], map);
    assert.equal(selection.mode, 'smoke');
    assert.equal(selection.grep, '@smoke');
});

test('portal source selects portal tags plus smoke', () => {
    const selection = selectE2e(['src/otherland_client/src/portals/manager.js'], map);
    assert.equal(selection.mode, 'affected');
    assert.match(selection.grep, /@smoke/);
    assert.match(selection.grep, /@portals/);
    assert.match(selection.grep, /@editor/);
    assert.doesNotMatch(selection.grep, /FULL/);
});

test('editor source selects editor and portal tags plus smoke', () => {
    const selection = selectE2e(['src/otherland_client/src/editor/outliner.js'], map);
    assert.equal(selection.mode, 'affected');
    assert.equal(selection.grep.includes('@smoke'), true);
    assert.equal(selection.tags.includes('@editor'), true);
    assert.equal(selection.tags.includes('@portals'), true);
});

test('treehouse source selects the treehouse tag plus smoke', () => {
    const selection = selectE2e(['src/otherland_client/src/treehouse/treehouseJoin.js'], map);
    assert.deepEqual(selection.tags, ['@smoke', '@treehouse']);
    assert.equal(selection.grep, '@smoke|@treehouse');
});

test('canister changes run the full suite', () => {
    const selection = selectE2e(['src/otherland_network/user_node.mo'], map);
    assert.equal(selection.mode, 'full');
    assert.equal(selection.grep, 'FULL');
});

test('candid and lockfile changes run the full suite', () => {
    assert.equal(selectE2e(['src/otherland_network/administrator.did'], map).grep, 'FULL');
    assert.equal(selectE2e(['package.json'], map).grep, 'FULL');
    assert.equal(selectE2e(['package-lock.json'], map).grep, 'FULL');
});

test('playwright fixtures, config, and CI workflow run the full suite', () => {
    assert.equal(selectE2e(['e2e/fixtures.js'], map).grep, 'FULL');
    assert.equal(selectE2e(['e2e/playwright.config.js'], map).grep, 'FULL');
    assert.equal(selectE2e(['.github/workflows/mops-test.yml'], map).grep, 'FULL');
});

test('shared core paths run the full suite', () => {
    assert.equal(selectE2e(['src/otherland_client/src/network/peermesh/peerConnect.js'], map).grep, 'FULL');
    assert.equal(selectE2e(['src/otherland_client/src/runtime/worldLoader.js'], map).grep, 'FULL');
    assert.equal(selectE2e(['src/otherland_client/src/runtime/worldLod.js'], map).grep, 'FULL');
    assert.equal(selectE2e(['src/otherland_client/src/khet/load.js'], map).grep, 'FULL');
    assert.equal(selectE2e(['src/otherland_client/src/identity/user.js'], map).grep, 'FULL');
    assert.equal(selectE2e(['src/otherland_client/src/index.js'], map).grep, 'FULL');
    assert.equal(selectE2e(['src/otherland_client/src/menu.js'], map).grep, 'FULL');
});

test('unmapped files under src run the full suite', () => {
    const selection = selectE2e(['src/otherland_client/src/brand-new-feature/widget.js'], map);
    assert.equal(selection.mode, 'full');
    assert.equal(selection.grep, 'FULL');
});

test('a mapped file plus a full-suite trigger still runs FULL', () => {
    const selection = selectE2e([
        'src/otherland_client/src/portals/manager.js',
        'src/otherland_network/administrator.mo',
    ], map);
    assert.equal(selection.grep, 'FULL');
});

test('glob matching supports folders, stars, and nested did files', () => {
    assert.equal(matchesGlob('src/otherland_client/src/portals/manager.js', 'src/otherland_client/src/portals/**'), true);
    assert.equal(matchesGlob('src/otherland_client/src/runtime/worldLoader.test.js', 'src/otherland_client/src/runtime/worldLoader*'), true);
    assert.equal(matchesGlob('src/otherland_network/user_node.did', '**/*.did'), true);
    assert.equal(matchesGlob('README.md', 'src/otherland_client/src/portals/**'), false);
});
