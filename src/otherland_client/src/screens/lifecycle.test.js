import { describe, expect, it } from 'vitest';
import { lifecycleAction, nextScreenActive, screenDistance } from './lifecycle.js';

describe('screen distance lifecycle', () => {
    it('measures distance from the camera to a screen pose', () => {
        expect(screenDistance({ x: 0, y: 0, z: 0 }, [3, 4, 0])).toBe(5);
        expect(screenDistance([0, 0, 0], { x: 0, y: 0, z: 10 })).toBe(10);
    });

    it('activates inside the view radius and uses hysteresis before unloading', () => {
        expect(nextScreenActive({ distance: 20, viewDistance: 36, currentlyActive: false })).toBe(true);
        expect(nextScreenActive({ distance: 40, viewDistance: 36, currentlyActive: false })).toBe(false);
        expect(nextScreenActive({ distance: 40, viewDistance: 36, currentlyActive: true, hysteresis: 6 })).toBe(true);
        expect(nextScreenActive({ distance: 43, viewDistance: 36, currentlyActive: true, hysteresis: 6 })).toBe(false);
    });

    it('pauses far video, unloads far pages, and falls back for webpages in VR', () => {
        expect(lifecycleAction({ active: false, playback: 'video' })).toBe('pause');
        expect(lifecycleAction({ active: false, playback: 'iframe' })).toBe('unload');
        expect(lifecycleAction({ active: true, playback: 'embed', xrPresenting: true })).toBe('fallback');
        expect(lifecycleAction({ active: true, playback: 'video', xrPresenting: true })).toBe('play');
        expect(lifecycleAction({ active: true, playback: 'iframe', xrPresenting: false })).toBe('play');
    });
});
