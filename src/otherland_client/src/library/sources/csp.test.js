import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..');

const REQUIRED_CONNECT = [
    'https://0.peerjs.com',
    'wss://0.peerjs.com',
    'https://raw.githubusercontent.com',
    'https://api.github.com',
    'https://github.com',
    'https://objects.githubusercontent.com',
    'https://api.polyhaven.com',
    'https://cdn.polyhaven.org',
    'https://dl.polyhaven.org',
    'https://cdn.polyhaven.com',
    'https://api.poly.pizza',
    'https://static.poly.pizza',
    'https://storage.googleapis.com',
];

const REQUIRED_IMG = [
    'https://raw.githubusercontent.com',
    'https://cdn.polyhaven.com',
    'https://cdn.polyhaven.org',
    'https://dl.polyhaven.org',
    'https://static.poly.pizza',
];

function htmlCsp(source) {
    const match = source.match(/Content-Security-Policy":\s*"([^"]+)"/)
        || source.match(/Content-Security-Policy:\s*([^\n]+)/);
    return match ? match[1] : '';
}

describe('asset canister CSP', () => {
    it('allows PeerJS and online library hosts in .ic-assets.json5 and _headers', () => {
        const assets = readFileSync(join(clientRoot, '.ic-assets.json5'), 'utf8');
        const headers = readFileSync(join(clientRoot, 'assets/_headers'), 'utf8');
        for (const source of [htmlCsp(assets), htmlCsp(headers)]) {
            expect(source).toMatch(/connect-src/);
            expect(source).toMatch(/img-src/);
            expect(source).toMatch(/frame-src[^;]*https:/);
            expect(source).toMatch(/media-src[^;]*https:/);
            expect(source).not.toMatch(/https:\/\/github\.comhttps:\/\//);
            for (const host of REQUIRED_CONNECT) {
                expect(source).toContain(host);
            }
            for (const host of REQUIRED_IMG) {
                expect(source).toContain(host);
            }
        }
    });
});
