import { describe, expect, it } from 'vitest';
import { createHistory } from './history.js';

describe('editor history', () => {
    it('pushes, undoes, and redoes in order', () => {
        const history = createHistory({ limit: 10 });
        expect(history.canUndo()).toBe(false);
        expect(history.canRedo()).toBe(false);

        history.push({ type: 'transform', khetId: 'a', before: 1, after: 2 });
        history.push({ type: 'transform', khetId: 'a', before: 2, after: 3 });
        expect(history.canUndo()).toBe(true);

        expect(history.undo()).toMatchObject({ after: 3 });
        expect(history.canRedo()).toBe(true);
        expect(history.undo()).toMatchObject({ after: 2 });
        expect(history.canUndo()).toBe(false);

        expect(history.redo()).toMatchObject({ after: 2 });
        expect(history.redo()).toMatchObject({ after: 3 });
        expect(history.canRedo()).toBe(false);
    });

    it('drops the redo branch after a new push and stays bounded', () => {
        const history = createHistory({ limit: 10 });
        history.push({ id: 1 });
        history.push({ id: 2 });
        history.undo();
        history.push({ id: 3 });
        expect(history.canRedo()).toBe(false);
        expect(history.undo()).toEqual({ id: 3 });
        expect(history.undo()).toEqual({ id: 1 });
        expect(history.undo()).toBeNull();

        const bounded = createHistory({ limit: 2 });
        bounded.push({ id: 'a' });
        bounded.push({ id: 'b' });
        bounded.push({ id: 'c' });
        expect(bounded.size).toBe(2);
        expect(bounded.undo()).toEqual({ id: 'c' });
        expect(bounded.undo()).toEqual({ id: 'b' });
        expect(bounded.canUndo()).toBe(false);

        history.clear();
        expect(history.canUndo()).toBe(false);
        expect(history.canRedo()).toBe(false);
    });
});
