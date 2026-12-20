const LEVELS = {
    debug: 10,
    info: 20,
    warn: 30,
    error: 40,
    silent: 100,
};

function normalizeLevel(value) {
    if (typeof value !== 'string') return null;
    const level = value.trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(LEVELS, level) ? level : null;
}

function readQueryLevel() {
    try {
        const search = globalThis.window?.location?.search;
        if (!search) return null;
        return normalizeLevel(new URLSearchParams(search).get('logLevel'));
    } catch {
        return null;
    }
}

function readStoredLevel() {
    try {
        const storage = globalThis.localStorage;
        if (!storage || typeof storage.getItem !== 'function') return null;
        return normalizeLevel(storage.getItem('otherland:logLevel'));
    } catch {
        return null;
    }
}

function defaultLevel() {
    return import.meta.env?.DEV ? 'info' : 'warn';
}

/** Active level: URL `?logLevel=`, then `localStorage.otherland:logLevel`, then env default. */
export function getLogLevel() {
    return readQueryLevel() || readStoredLevel() || defaultLevel();
}

function isEnabled(level) {
    return LEVELS[level] >= LEVELS[getLogLevel()];
}

function emit(method, level, namespace, args) {
    if (!isEnabled(level)) return;
    const writer = console[method] || console.log;
    if (namespace) writer.call(console, `[${namespace}]`, ...args);
    else writer.call(console, ...args);
}

/** Namespaced logger with debug / info / warn / error methods. */
export function createLogger(namespace = '') {
    return {
        debug: (...args) => emit('debug', 'debug', namespace, args),
        info: (...args) => emit('info', 'info', namespace, args),
        warn: (...args) => emit('warn', 'warn', namespace, args),
        error: (...args) => emit('error', 'error', namespace, args),
    };
}
