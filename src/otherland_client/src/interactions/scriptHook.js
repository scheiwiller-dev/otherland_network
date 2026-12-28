/**
 * Phase C hook for sandboxed Khet scripts. Until a runtime is attached,
 * script actions stay a safe no-op so worlds keep loading.
 */

let scriptHandler = null;

export function registerScriptHandler(handler) {
    scriptHandler = typeof handler === 'function' ? handler : null;
    return scriptHandler;
}

export function clearScriptHandler() {
    scriptHandler = null;
}

export function hasScriptHandler() {
    return typeof scriptHandler === 'function';
}

export async function runScriptAction(point, context = {}) {
    if (typeof scriptHandler !== 'function') {
        return { ok: true, skipped: true, reason: 'no-script-runtime' };
    }
    const result = await scriptHandler({
        point,
        khetId: point?.khetId || context.khetId || '',
        handler: point?.action?.handler || context.handler || '',
        payload: point?.action?.payload || context.payload || null,
        source: context.source || 'use',
        fromRemote: Boolean(context.fromRemote),
    });
    if (result === false) return { ok: false, skipped: false };
    return { ok: true, skipped: false, result };
}
