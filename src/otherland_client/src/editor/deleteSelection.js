/**
 * Editor Delete button state and keyboard shortcut helpers.
 * Scene editor owns the actual confirm + persist path.
 */

export const EDITOR_DELETE_BUTTON_IDS = [
    'scene-editor-delete',
    'scene-editor-outliner-delete',
];

export function isEditorTypingTarget(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target.isContentEditable);
}

export function hasEditorSelection({
    selectedKhetId = null,
    selectedPortalId = null,
    selectedScreenId = null,
    selectedLightId = null,
} = {}) {
    return Boolean(selectedKhetId || selectedPortalId || selectedScreenId || selectedLightId);
}

export function isEditorDeleteShortcut(event) {
    if (!event || event.repeat) return false;
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    const key = typeof event.key === 'string' ? event.key : '';
    return key === 'Delete' || key === 'Backspace';
}

export function shouldHandleEditorDeleteShortcut(event, { editorActive = false } = {}) {
    if (!editorActive) return false;
    if (!isEditorDeleteShortcut(event)) return false;
    if (isEditorTypingTarget(event.target)) return false;
    return true;
}

export function syncEditorDeleteButtons(doc = globalThis.document, enabled = false) {
    if (!doc?.getElementById) return;
    for (const id of EDITOR_DELETE_BUTTON_IDS) {
        const button = doc.getElementById(id);
        if (!button) continue;
        button.disabled = !enabled;
        button.setAttribute('aria-disabled', enabled ? 'false' : 'true');
        button.title = enabled ? 'Delete selected (Delete / Backspace)' : 'Select an object to delete';
    }
}
