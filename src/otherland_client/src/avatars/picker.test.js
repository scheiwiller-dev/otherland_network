import { describe, expect, it } from 'vitest';
import {
    buildJoinPickerOptions,
    loadLastAvatarPick,
    resolveRememberedPick,
    saveLastAvatarPick,
    shouldSkipPicker,
    worldPickKey,
} from './picker.js';

function memoryStorage(initial = {}) {
    const map = new Map(Object.entries(initial));
    return {
        getItem: (key) => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => { map.set(key, String(value)); },
    };
}

const standards = [
    { id: 'std-1', name: 'Guide', libraryId: 'lib_guide', khetId: 'khet-guide', hash: 'h1' },
];
const customState = {
    avatars: [{ id: 'mine', libraryId: 'lib_mine', name: 'Mine', hash: 'h2' }],
    defaultId: 'mine',
};

describe('join-picker option filtering', () => {
    it('shows custom avatars only when the world allows them', () => {
        const open = buildJoinPickerOptions({
            policy: { mode: 'allow_custom', allowViewerOnly: true },
            standardAvatars: standards,
            customState,
        });
        expect(open.options.map((item) => item.kind)).toEqual(['standard', 'custom', 'viewer']);
        expect(open.showCustom).toBe(true);

        const locked = buildJoinPickerOptions({
            policy: { mode: 'world_only', allowViewerOnly: true },
            standardAvatars: standards,
            customState,
        });
        expect(locked.options.map((item) => item.kind)).toEqual(['standard', 'viewer']);
        expect(locked.customs).toEqual([]);
        expect(locked.showCustom).toBe(false);
    });

    it('hides viewer-only when the owner turns it off and a usable avatar exists', () => {
        const locked = buildJoinPickerOptions({
            policy: { mode: 'world_only', allowViewerOnly: false },
            standardAvatars: standards,
            customState,
        });
        expect(locked.options.map((item) => item.kind)).toEqual(['standard']);
        expect(locked.policy.allowViewerOnly).toBe(false);
    });

    it('offers viewer-only and a Profile hint when nothing else is available', () => {
        const empty = buildJoinPickerOptions({
            policy: { mode: 'allow_custom', allowViewerOnly: false },
            standardAvatars: [],
            customState: { avatars: [], defaultId: null },
        });
        expect(empty.options.map((item) => item.kind)).toEqual(['viewer']);
        expect(empty.customHint).toMatch(/Profile/);
        expect(empty.policy.forcedViewerFallback).toBe(true);
    });

    it('remembers the last valid pick for one-click entry', () => {
        const storage = memoryStorage();
        const key = worldPickKey({ nodeType: 2, nodeId: 'node-1' });
        saveLastAvatarPick(key, { kind: 'custom', id: 'mine' }, storage);
        const last = loadLastAvatarPick(key, storage);
        const built = buildJoinPickerOptions({
            policy: { mode: 'allow_custom', allowViewerOnly: true },
            standardAvatars: standards,
            customState,
        });
        const remembered = resolveRememberedPick(last, built.options, customState);
        expect(remembered).toEqual({ kind: 'custom', id: 'mine' });
        expect(shouldSkipPicker(built.options, remembered, { remember: true })).toBe(true);

        const worldOnly = buildJoinPickerOptions({
            policy: { mode: 'world_only', allowViewerOnly: true },
            standardAvatars: standards,
            customState,
        });
        expect(resolveRememberedPick(last, worldOnly.options, customState)).toEqual({
            kind: 'standard',
            id: 'std-1',
        });
    });
});
