import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    clearScriptHandler,
    hasScriptHandler,
    registerScriptHandler,
    runScriptAction,
} from './scriptHook.js';

describe('Phase C script hook', () => {
    afterEach(() => {
        clearScriptHandler();
    });

    it('no-ops safely when no script runtime is attached', async () => {
        expect(hasScriptHandler()).toBe(false);
        const result = await runScriptAction({
            khetId: 'npc-1',
            action: { kind: 'script', handler: 'wave' },
        });
        expect(result).toMatchObject({ ok: true, skipped: true });
    });

    it('forwards script actions to a registered Phase C handler', async () => {
        const handler = vi.fn(async () => ({ waved: true }));
        registerScriptHandler(handler);
        const point = { khetId: 'npc-1', action: { kind: 'script', handler: 'wave', payload: { tone: 'warm' } } };
        const result = await runScriptAction(point, { source: 'use' });
        expect(handler).toHaveBeenCalledWith(expect.objectContaining({
            khetId: 'npc-1',
            handler: 'wave',
        }));
        expect(result.ok).toBe(true);
        expect(result.result).toEqual({ waved: true });
    });
});
