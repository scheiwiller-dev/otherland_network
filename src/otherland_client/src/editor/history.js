/** Bounded undo/redo stack for 3D editor commands. */

export const DEFAULT_HISTORY_LIMIT = 50;

export function createHistory({ limit = DEFAULT_HISTORY_LIMIT } = {}) {
    const max = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : DEFAULT_HISTORY_LIMIT;
    const undoStack = [];
    const redoStack = [];

    return {
        push(command) {
            if (!command || typeof command !== 'object') return;
            undoStack.push(command);
            if (undoStack.length > max) undoStack.shift();
            redoStack.length = 0;
        },
        undo() {
            const command = undoStack.pop();
            if (!command) return null;
            redoStack.push(command);
            return command;
        },
        redo() {
            const command = redoStack.pop();
            if (!command) return null;
            undoStack.push(command);
            if (undoStack.length > max) undoStack.shift();
            return command;
        },
        canUndo() {
            return undoStack.length > 0;
        },
        canRedo() {
            return redoStack.length > 0;
        },
        clear() {
            undoStack.length = 0;
            redoStack.length = 0;
        },
        get size() {
            return undoStack.length;
        },
    };
}

export const editorHistory = createHistory();
