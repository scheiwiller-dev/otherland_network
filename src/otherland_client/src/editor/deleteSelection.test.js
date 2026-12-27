import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
    hasEditorSelection,
    isEditorTypingTarget,
    shouldHandleEditorDeleteShortcut,
    syncEditorDeleteButtons,
} from './deleteSelection.js';

function button() {
    return {
        disabled: false,
        title: '',
        attrs: {},
        setAttribute(name, value) { this.attrs[name] = value; },
    };
}

describe('editor delete button and shortcut', () => {
    it('keeps Delete in the left Scene panel and disables it with no selection', () => {
        const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
        const left = html.slice(html.indexOf('id="scene-editor-left"'), html.indexOf('id="scene-editor-right"'));
        expect(left).toContain('id="scene-editor-outliner-delete"');
        expect(left).toContain('>Delete</button>');
        expect(html).toContain('id="scene-editor-delete"');

        const outliner = button();
        const inspector = button();
        const doc = {
            getElementById(id) {
                if (id === 'scene-editor-outliner-delete') return outliner;
                if (id === 'scene-editor-delete') return inspector;
                return null;
            },
        };
        syncEditorDeleteButtons(doc, hasEditorSelection({}));
        expect(outliner.disabled).toBe(true);
        expect(inspector.disabled).toBe(true);
        expect(outliner.attrs['aria-disabled']).toBe('true');

        syncEditorDeleteButtons(doc, hasEditorSelection({ selectedPortalId: 'door-1' }));
        expect(outliner.disabled).toBe(false);
        expect(inspector.disabled).toBe(false);
        expect(hasEditorSelection({ selectedLightId: 'lamp-1' })).toBe(true);
        expect(hasEditorSelection({ selectedScreenId: 'screen-1' })).toBe(true);
        expect(hasEditorSelection({ selectedKhetId: 'khet-1' })).toBe(true);
    });

    it('handles Delete and Backspace unless focus is in a typing field', () => {
        expect(shouldHandleEditorDeleteShortcut(
            { key: 'Delete', target: { tagName: 'CANVAS' } },
            { editorActive: true },
        )).toBe(true);
        expect(shouldHandleEditorDeleteShortcut(
            { key: 'Backspace', target: { tagName: 'DIV' } },
            { editorActive: true },
        )).toBe(true);
        expect(shouldHandleEditorDeleteShortcut(
            { key: 'Delete', target: { tagName: 'INPUT' } },
            { editorActive: true },
        )).toBe(false);
        expect(shouldHandleEditorDeleteShortcut(
            { key: 'Backspace', target: { tagName: 'TEXTAREA' } },
            { editorActive: true },
        )).toBe(false);
        expect(shouldHandleEditorDeleteShortcut(
            { key: 'Delete', target: { tagName: 'SELECT' } },
            { editorActive: true },
        )).toBe(false);
        expect(isEditorTypingTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
        expect(shouldHandleEditorDeleteShortcut(
            { key: 'Delete', target: { tagName: 'DIV', isContentEditable: true } },
            { editorActive: true },
        )).toBe(false);
        expect(shouldHandleEditorDeleteShortcut(
            { key: 'Delete', target: { tagName: 'CANVAS' } },
            { editorActive: false },
        )).toBe(false);
        expect(shouldHandleEditorDeleteShortcut(
            { key: 'Delete', repeat: true, target: { tagName: 'CANVAS' } },
            { editorActive: true },
        )).toBe(false);
    });
});
