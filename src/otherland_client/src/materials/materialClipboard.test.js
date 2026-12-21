import { beforeEach, describe, expect, it } from 'vitest';
import { configFromPreset, defaultMaterialConfig } from './materialConfig.js';
import {
    clearMaterialClipboard,
    clipboardMatches,
    copyMaterialToClipboard,
    hasMaterialClipboard,
    peekMaterialClipboard,
    similarKhetIds,
} from './materialClipboard.js';
import { createHistory } from '../editor/history.js';

describe('material clipboard', () => {
    beforeEach(() => {
        clearMaterialClipboard();
    });

    it('copies and pastes a material snapshot without sharing references', () => {
        const config = configFromPreset('brick');
        const albedo = new Uint8Array([1, 2, 3, 4]);
        copyMaterialToClipboard(config, albedo);
        expect(hasMaterialClipboard()).toBe(true);
        const peeked = peekMaterialClipboard();
        expect(peeked.config.preset).toBe('brick');
        expect(Array.from(peeked.albedo)).toEqual([1, 2, 3, 4]);
        peeked.config.preset = 'wood';
        peeked.albedo[0] = 9;
        expect(peekMaterialClipboard().config.preset).toBe('brick');
        expect(peekMaterialClipboard().albedo[0]).toBe(1);
        expect(clipboardMatches(config, albedo)).toBe(true);
        expect(clipboardMatches(defaultMaterialConfig(), null)).toBe(false);
    });

    it('finds similar objects by GLB hash and records grouped material undo', () => {
        const khets = {
            wallA: { khetId: 'wallA', hash: 'aaa', khetType: 'SceneObject', originalSize: [4, 3, 0.25] },
            wallB: { khetId: 'wallB', hash: 'aaa', khetType: 'SceneObject', originalSize: [4, 3, 0.25] },
            chair: { khetId: 'chair', hash: 'bbb', khetType: 'SceneObject', originalSize: [1, 1, 1] },
            avatar: { khetId: 'avatar', hash: 'aaa', khetType: 'Avatar', originalSize: [1, 2, 1] },
        };
        expect(similarKhetIds(khets, khets.wallA)).toEqual(['wallB']);

        const history = createHistory();
        const before = { config: defaultMaterialConfig(), albedo: null };
        const after = { config: configFromPreset('brick'), albedo: null };
        history.push({
            type: 'group',
            commands: [
                { type: 'material', khetId: 'wallB', before, after },
            ],
        });
        expect(history.undo().type).toBe('group');
        expect(history.redo().commands[0].khetId).toBe('wallB');
    });
});
