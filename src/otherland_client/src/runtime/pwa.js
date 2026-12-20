/**
 * Register the production service worker. Vite dev stays untouched.
 */
export function registerPwa({
    prod = Boolean(import.meta.env?.PROD),
    serviceWorker = globalThis.navigator?.serviceWorker,
} = {}) {
    if (!prod) return Promise.resolve(null);
    if (!serviceWorker || typeof serviceWorker.register !== 'function') {
        return Promise.resolve(null);
    }
    return serviceWorker.register('/sw.js').catch(() => null);
}
