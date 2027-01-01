/* Otherland Network production service worker.
 * Network-first for HTML and ICP/API traffic; stale-while-revalidate for the app shell.
 */
const CACHE_NAME = 'otherland-shell-v1';
const SHELL_URLS = ['/', '/index.html', '/manifest.json', '/icon-192.png', '/icon-512.png', '/icon.svg'];

function isApiOrCanisterRequest(url) {
    const host = url.hostname || '';
    const path = url.pathname || '';
    if (path.startsWith('/api/') || path.startsWith('/api?')) return true;
    if (url.port === '8000') return true;
    if (host.endsWith('.ic0.app') || host.endsWith('.icp0.io') || host.endsWith('.icp-api.io')) return true;
    if (path.includes('/api/v2/') || path.includes('/api/v3/')) return true;
    return false;
}

function isHtmlRequest(request, url) {
    if (request.mode === 'navigate') return true;
    if (request.destination === 'document') return true;
    return url.pathname === '/' || url.pathname.endsWith('.html');
}

function isStaticAsset(request, url) {
    if (request.method !== 'GET') return false;
    if (url.origin !== self.location.origin) return false;
    return /\.(?:js|css|png|jpg|jpeg|svg|webp|woff2?|ico|glb|json|map)$/i.test(url.pathname)
        || url.pathname.startsWith('/assets/');
}

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)).then(() => self.skipWaiting()),
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => Promise.all(
            keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)),
        )).then(() => self.clients.claim()),
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    let url;
    try {
        url = new URL(request.url);
    } catch {
        return;
    }

    if (isApiOrCanisterRequest(url) || isHtmlRequest(request, url)) {
        event.respondWith(
            fetch(request).then((response) => {
                if (response && response.ok && isHtmlRequest(request, url)) {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                }
                return response;
            }).catch(() => caches.match(request).then((cached) => cached || caches.match('/index.html'))),
        );
        return;
    }

    if (!isStaticAsset(request, url)) return;

    event.respondWith(
        caches.open(CACHE_NAME).then(async (cache) => {
            const cached = await cache.match(request);
            const network = fetch(request).then((response) => {
                if (response && response.ok) cache.put(request, response.clone());
                return response;
            }).catch(() => cached);
            return cached || network;
        }),
    );
});
