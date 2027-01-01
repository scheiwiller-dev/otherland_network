import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { showConfirmDialog, showNoticeDialog, showPickerDialog, showPromptDialog } from './dialogs.js';

function createClassList(initial = []) {
    const classes = new Set(initial);
    return {
        add(...names) { names.forEach((name) => classes.add(name)); },
        remove(...names) { names.forEach((name) => classes.delete(name)); },
        contains(name) { return classes.has(name); },
        toggle(name, force) {
            const on = force === undefined ? !classes.has(name) : Boolean(force);
            if (on) classes.add(name);
            else classes.delete(name);
            return on;
        },
    };
}

function createElement(tag) {
    const listeners = {};
    const element = {
        tag,
        id: '',
        type: '',
        textContent: '',
        children: [],
        classList: createClassList(),
        attributes: {},
        setAttribute(name, value) { this.attributes[name] = String(value); },
        appendChild(child) {
            this.children.push(child);
            child.parent = this;
            return child;
        },
        addEventListener(type, fn) {
            (listeners[type] ||= []).push(fn);
        },
        removeEventListener(type, fn) {
            listeners[type] = (listeners[type] || []).filter((listener) => listener !== fn);
        },
        focus: vi.fn(),
        click(event = {}) {
            const payload = { type: 'click', target: element, preventDefault() {}, ...event };
            return Promise.all((listeners.click || []).map((fn) => fn(payload)));
        },
        dispatch(type, event) {
            return Promise.all((listeners[type] || []).map((fn) => fn(event)));
        },
    };
    Object.defineProperty(element, 'className', {
        get() { return [...element.classList.contains('hidden') ? ['hidden'] : []].join(' '); },
        set(value) {
            String(value).split(/\s+/).filter(Boolean).forEach((name) => element.classList.add(name));
        },
    });
    Object.defineProperty(element, 'innerHTML', {
        get() { return ''; },
        set() { element.children = []; },
    });
    return element;
}

function installDom() {
    const ids = [
        'app-dialog-modal',
        'app-dialog-title',
        'app-dialog-message',
        'app-dialog-cancel',
        'app-dialog-confirm',
        'app-dialog-options',
        'app-dialog-card',
    ];
    const nodes = Object.fromEntries(ids.map((id) => {
        const node = createElement(id.includes('modal') ? 'div' : id.includes('button') || id.includes('confirm') || id.includes('cancel') ? 'button' : 'div');
        node.id = id;
        if (id === 'app-dialog-modal' || id === 'app-dialog-cancel' || id === 'app-dialog-options') {
            node.classList.add('hidden');
        }
        return [id, node];
    }));
    const docListeners = {};
    const previous = createElement('button');
    previous.id = 'previous-focus';
    previous.focus = vi.fn();

    const doc = {
        activeElement: previous,
        pointerLockElement: { id: 'canvas' },
        exitPointerLock: vi.fn(),
        body: createElement('body'),
        getElementById(id) { return nodes[id] || null; },
        createElement,
        addEventListener(type, fn) { (docListeners[type] ||= []).push(fn); },
        removeEventListener(type, fn) {
            docListeners[type] = (docListeners[type] || []).filter((listener) => listener !== fn);
        },
        keydown(event) {
            return Promise.all((docListeners.keydown || []).map((fn) => fn(event)));
        },
    };
    globalThis.document = doc;
    return { doc, nodes, previous };
}

async function flushOpen() {
    await Promise.resolve();
}

describe('in-app dialogs', () => {
    let env;

    beforeEach(() => {
        env = installDom();
    });

    afterEach(() => {
        delete globalThis.document;
    });

    it('closes a notice on OK and restores focus', async () => {
        const pending = showNoticeDialog({ title: 'Saved', message: 'Friend request sent!', buttonLabel: 'OK' });
        await flushOpen();
        expect(env.nodes['app-dialog-modal'].classList.contains('hidden')).toBe(false);
        expect(env.nodes['app-dialog-title'].textContent).toBe('Saved');
        expect(env.nodes['app-dialog-message'].textContent).toBe('Friend request sent!');
        expect(env.nodes['app-dialog-cancel'].classList.contains('hidden')).toBe(true);
        expect(env.doc.exitPointerLock).toHaveBeenCalled();

        await env.nodes['app-dialog-confirm'].click();
        await expect(pending).resolves.toBeUndefined();
        expect(env.nodes['app-dialog-modal'].classList.contains('hidden')).toBe(true);
        expect(env.previous.focus).toHaveBeenCalled();
    });

    it('closes a notice on Escape or backdrop click', async () => {
        const escapePending = showNoticeDialog({ message: 'Escape me' });
        await flushOpen();
        await env.doc.keydown({ key: 'Escape', preventDefault() {} });
        await expect(escapePending).resolves.toBeUndefined();

        const backdropPending = showNoticeDialog({ message: 'Backdrop' });
        await flushOpen();
        await env.nodes['app-dialog-modal'].click({ target: env.nodes['app-dialog-modal'] });
        await expect(backdropPending).resolves.toBeUndefined();
    });

    it('resolves confirm true or false from the matching action', async () => {
        const confirmed = showConfirmDialog({
            title: 'Remove',
            message: 'Remove this resource from your library?',
            confirmLabel: 'Remove',
            cancelLabel: 'Keep',
            danger: true,
        });
        await flushOpen();
        expect(env.nodes['app-dialog-cancel'].classList.contains('hidden')).toBe(false);
        expect(env.nodes['app-dialog-confirm'].classList.contains('danger')).toBe(true);
        await env.nodes['app-dialog-confirm'].click();
        await expect(confirmed).resolves.toBe(true);

        const cancelled = showConfirmDialog({ message: 'Accept friend request?' });
        await flushOpen();
        await env.nodes['app-dialog-cancel'].click();
        await expect(cancelled).resolves.toBe(false);

        const escaped = showConfirmDialog({ message: 'Accept friend request?' });
        await flushOpen();
        await env.doc.keydown({ key: 'Escape', preventDefault() {} });
        await expect(escaped).resolves.toBe(false);
    });

    it('resolves a picker choice or null on cancel', async () => {
        const picked = showPickerDialog({
            title: 'Invite to my node',
            message: 'Choose a node',
            choices: [
                { id: 'aaaaa-aa', label: 'Dock' },
                { id: 'bbbbb-bb', label: 'bbbbb-bb' },
            ],
        });
        await flushOpen();
        expect(env.nodes['app-dialog-options'].classList.contains('hidden')).toBe(false);
        expect(env.nodes['app-dialog-confirm'].classList.contains('hidden')).toBe(true);
        const first = env.nodes['app-dialog-options'].children[0];
        await first.click();
        await expect(picked).resolves.toBe('aaaaa-aa');

        const cancelled = showPickerDialog({
            choices: [{ id: 'aaaaa-aa', label: 'Dock' }],
        });
        await flushOpen();
        await env.nodes['app-dialog-cancel'].click();
        await expect(cancelled).resolves.toBeNull();
    });

    it('resolves an in-app prompt value or null on cancel', async () => {
        const pending = showPromptDialog({
            title: 'Rename folder',
            message: 'Choose a new folder name.',
            defaultValue: 'Folder',
        });
        await flushOpen();
        const input = env.nodes['app-dialog-options'].children.find((child) => child.id === 'app-dialog-prompt');
        expect(input).toBeTruthy();
        input.value = 'Gallery';
        await env.nodes['app-dialog-confirm'].click();
        await expect(pending).resolves.toBe('Gallery');

        const cancelled = showPromptDialog({ defaultValue: 'Keep' });
        await flushOpen();
        await env.nodes['app-dialog-cancel'].click();
        await expect(cancelled).resolves.toBeNull();
    });
});
