import { describe, expect, it } from 'vitest';
import {
    detectScreenKind,
    resolvePlaybackUrl,
    validateScreenUrl,
    vimeoEmbedUrl,
    youtubeEmbedUrl,
} from './url.js';

describe('screen URL validation and embed normalization', () => {
    it('allows https URLs and local development http hosts', () => {
        expect(validateScreenUrl('https://example.com/watch').ok).toBe(true);
        expect(validateScreenUrl('http://localhost:3000/clip.mp4').ok).toBe(true);
        expect(validateScreenUrl('http://127.0.0.1/video.webm').ok).toBe(true);
    });

    it('rejects javascript, data, file, and remote http URLs with a clear error', () => {
        expect(validateScreenUrl('javascript:alert(1)').error).toMatch(/Blocked URL scheme/);
        expect(validateScreenUrl('data:text/html,hi').ok).toBe(false);
        expect(validateScreenUrl('file:///etc/passwd').ok).toBe(false);
        expect(validateScreenUrl('http://example.com').error).toMatch(/https/);
        expect(validateScreenUrl('').error).toMatch(/Enter a webpage or video URL/);
    });

    it('normalizes YouTube watch, short, and shorts links to embed URLs', () => {
        expect(youtubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toContain('/embed/dQw4w9WgXcQ');
        expect(youtubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ')).toContain('/embed/dQw4w9WgXcQ');
        expect(youtubeEmbedUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toContain('/embed/dQw4w9WgXcQ');
        const embed = youtubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ', { muted: true, autoplay: true, loop: true });
        expect(embed).toContain('mute=1');
        expect(embed).toContain('autoplay=1');
        expect(embed).toContain('loop=1');
    });

    it('normalizes Vimeo page URLs to the player embed', () => {
        expect(vimeoEmbedUrl('https://vimeo.com/123456789')).toBe('https://player.vimeo.com/video/123456789?autoplay=1&muted=1');
        expect(vimeoEmbedUrl('https://player.vimeo.com/video/123456789')).toContain('/video/123456789');
    });

    it('detects direct video feeds versus webpages in auto mode', () => {
        expect(detectScreenKind('https://cdn.example.com/clip.mp4').playback).toBe('video');
        expect(detectScreenKind('https://cdn.example.com/live.m3u8').playback).toBe('video');
        expect(detectScreenKind('https://cdn.example.com/clip.webm', 'webpage').playback).toBe('iframe');
        expect(detectScreenKind('https://example.com/page', 'video').playback).toBe('video');
        expect(detectScreenKind('https://www.youtube.com/watch?v=dQw4w9WgXcQ').playback).toBe('embed');
        expect(resolvePlaybackUrl('https://vimeo.com/99').displayUrl).toContain('player.vimeo.com/video/99');
    });
});
