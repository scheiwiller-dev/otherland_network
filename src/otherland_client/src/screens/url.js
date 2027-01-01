/**
 * URL validation, embed normalization, and screen mode detection.
 * Content always loads in the visitor browser; this module only classifies URLs.
 */

export const SCREEN_MODES = ['auto', 'video', 'webpage'];

const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.ogv', '.ogg', '.m3u8'];
const BLOCKED_PROTOCOLS = new Set(['javascript:', 'data:', 'file:', 'blob:', 'about:', 'vbscript:']);

function trimUrl(value) {
    return String(value || '').trim();
}

function isLocalDevHost(hostname) {
    const host = String(hostname || '').toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
}

function pathLooksLikeVideo(pathname) {
    const path = String(pathname || '').toLowerCase();
    return VIDEO_EXTENSIONS.some((ext) => path.endsWith(ext));
}

function youtubeIdFromUrl(parsed) {
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
        const id = parsed.pathname.split('/').filter(Boolean)[0];
        return id || null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com' || host === 'www.youtube-nocookie.com') {
        if (parsed.pathname === '/watch') return parsed.searchParams.get('v');
        const parts = parsed.pathname.split('/').filter(Boolean);
        if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
            return parts[1];
        }
    }
    return null;
}

function vimeoIdFromUrl(parsed) {
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (host === 'player.vimeo.com' && parts[0] === 'video' && parts[1]) return parts[1];
        const numeric = parts.find((part) => /^\d+$/.test(part));
        return numeric || null;
    }
    return null;
}

/**
 * Validate a user-supplied screen URL.
 * Allows https, plus http://localhost and http://127.0.0.1 for local development.
 */
export function validateScreenUrl(raw) {
    const value = trimUrl(raw);
    if (!value) {
        return { ok: false, error: 'Enter a webpage or video URL.' };
    }
    let parsed;
    try {
        parsed = new URL(value);
    } catch {
        return { ok: false, error: 'That URL is not valid. Use a full https:// address.' };
    }
    const protocol = parsed.protocol.toLowerCase();
    if (BLOCKED_PROTOCOLS.has(protocol)) {
        return { ok: false, error: `Blocked URL scheme (${protocol.replace(':', '')}). Use https:// links only.` };
    }
    if (protocol === 'https:') {
        return { ok: true, url: parsed.href, parsed };
    }
    if (protocol === 'http:' && isLocalDevHost(parsed.hostname)) {
        return { ok: true, url: parsed.href, parsed };
    }
    if (protocol === 'http:') {
        return { ok: false, error: 'Only https:// URLs are allowed, plus http://localhost for local development.' };
    }
    return { ok: false, error: `Blocked URL scheme (${protocol.replace(':', '')}). Use https:// links only.` };
}

/**
 * Normalize screen mode.
 * @param {string} mode
 * @returns {*}
 */
export function normalizeScreenMode(mode) {
    return SCREEN_MODES.includes(mode) ? mode : 'auto';
}

/**
 * Return whether direct video url.
 * @param {object} raw
 * @returns {boolean}
 */
export function isDirectVideoUrl(raw) {
    const checked = validateScreenUrl(raw);
    if (!checked.ok) return false;
    return pathLooksLikeVideo(checked.parsed.pathname);
}

/**
 * Youtube embed url.
 * @param {object} raw
 * @param {object} options Fields: autoplay, muted, loop.
 * @returns {void}
 */
export function youtubeEmbedUrl(raw, { autoplay = true, muted = true, loop = false } = {}) {
    const checked = validateScreenUrl(raw);
    if (!checked.ok) return null;
    const id = youtubeIdFromUrl(checked.parsed);
    if (!id) return null;
    const embed = new URL(`https://www.youtube.com/embed/${encodeURIComponent(id)}`);
    embed.searchParams.set('playsinline', '1');
    embed.searchParams.set('rel', '0');
    if (autoplay) embed.searchParams.set('autoplay', '1');
    if (muted) embed.searchParams.set('mute', '1');
    if (loop) {
        embed.searchParams.set('loop', '1');
        embed.searchParams.set('playlist', id);
    }
    return embed.href;
}

/**
 * Vimeo embed url.
 * @param {object} raw
 * @param {object} options Fields: autoplay, muted, loop.
 * @returns {void}
 */
export function vimeoEmbedUrl(raw, { autoplay = true, muted = true, loop = false } = {}) {
    const checked = validateScreenUrl(raw);
    if (!checked.ok) return null;
    const id = vimeoIdFromUrl(checked.parsed);
    if (!id) return null;
    const embed = new URL(`https://player.vimeo.com/video/${encodeURIComponent(id)}`);
    if (autoplay) embed.searchParams.set('autoplay', '1');
    if (muted) embed.searchParams.set('muted', '1');
    if (loop) embed.searchParams.set('loop', '1');
    return embed.href;
}

/**
 * Detect screen kind.
 * @param {object} raw
 * @param {string} mode
 * @returns {object}
 */
export function detectScreenKind(raw, mode = 'auto') {
    const resolvedMode = normalizeScreenMode(mode);
    const checked = validateScreenUrl(raw);
    if (!checked.ok) {
        return { kind: 'invalid', playback: 'none', error: checked.error, sourceUrl: trimUrl(raw), displayUrl: '' };
    }
    const youtube = youtubeEmbedUrl(checked.url);
    const vimeo = vimeoEmbedUrl(checked.url);
    const directVideo = pathLooksLikeVideo(checked.parsed.pathname);

    if (resolvedMode === 'video' || (resolvedMode === 'auto' && directVideo)) {
        return {
            kind: 'video',
            playback: 'video',
            sourceUrl: checked.url,
            displayUrl: checked.url,
            embed: false,
        };
    }

    if (youtube || vimeo) {
        return {
            kind: 'webpage',
            playback: 'embed',
            sourceUrl: checked.url,
            displayUrl: youtube || vimeo,
            embed: true,
            provider: youtube ? 'youtube' : 'vimeo',
        };
    }

    return {
        kind: 'webpage',
        playback: 'iframe',
        sourceUrl: checked.url,
        displayUrl: checked.url,
        embed: false,
    };
}

/**
 * Resolve playback url.
 * @param {object} raw
 * @param {string} mode
 * @param {object} options
 * @returns {void}
 */
export function resolvePlaybackUrl(raw, mode = 'auto', options = {}) {
    const detected = detectScreenKind(raw, mode);
    if (detected.kind === 'invalid') return detected;
    if (detected.provider === 'youtube') {
        return { ...detected, displayUrl: youtubeEmbedUrl(raw, options) };
    }
    if (detected.provider === 'vimeo') {
        return { ...detected, displayUrl: vimeoEmbedUrl(raw, options) };
    }
    return detected;
}
