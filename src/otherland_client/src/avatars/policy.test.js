import { describe, expect, it } from 'vitest';
import {
    AVATAR_MODE_ALLOW_CUSTOM,
    AVATAR_MODE_WORLD_ONLY,
    DEFAULT_AVATAR_POLICY,
    customAvatarSyncId,
    customIdFromSyncId,
    normalizeAvatarPolicy,
    policyAllowsCustom,
    policyFromCanister,
    policyToPeerConfig,
    resolveJoinPolicy,
} from './policy.js';

describe('avatar policy resolution', () => {
    it('defaults to allow_custom and viewer-only so empty worlds stay enterable', () => {
        expect(normalizeAvatarPolicy()).toEqual(DEFAULT_AVATAR_POLICY);
        expect(normalizeAvatarPolicy({})).toEqual({
            mode: AVATAR_MODE_ALLOW_CUSTOM,
            allowViewerOnly: true,
        });
        expect(policyFromCanister(null)).toEqual(DEFAULT_AVATAR_POLICY);
        expect(policyFromCanister([])).toEqual(DEFAULT_AVATAR_POLICY);
    });

    it('reads world_only and legacy freeAvatarChoice', () => {
        expect(normalizeAvatarPolicy({ mode: 'world_only', allowViewerOnly: false })).toEqual({
            mode: AVATAR_MODE_WORLD_ONLY,
            allowViewerOnly: false,
        });
        expect(normalizeAvatarPolicy({ freeAvatarChoice: false }).mode).toBe(AVATAR_MODE_WORLD_ONLY);
        expect(policyAllowsCustom({ mode: 'world_only' })).toBe(false);
        expect(policyAllowsCustom({ mode: 'allow_custom' })).toBe(true);
    });

    it('forces viewer-only when a world has no usable avatars', () => {
        const locked = resolveJoinPolicy(
            { mode: 'world_only', allowViewerOnly: false },
            { standardCount: 0, customCount: 2 },
        );
        expect(locked.allowViewerOnly).toBe(true);
        expect(locked.forcedViewerFallback).toBe(true);

        const open = resolveJoinPolicy(
            { mode: 'allow_custom', allowViewerOnly: false },
            { standardCount: 0, customCount: 1 },
        );
        expect(open.allowViewerOnly).toBe(false);
        expect(open.forcedViewerFallback).toBe(false);
    });

    it('keeps peer config and custom sync ids stable', () => {
        expect(policyToPeerConfig({ mode: 'world_only', allowViewerOnly: true })).toEqual({
            avatarMode: 'world_only',
            allowViewerOnly: true,
            freeAvatarChoice: false,
        });
        expect(customAvatarSyncId('hero')).toBe('custom:hero');
        expect(customIdFromSyncId('custom:hero')).toBe('hero');
    });
});
