import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../khet/controller.js', () => ({
    khetController: { khets: {} },
}));
vi.mock('../library/store.js', () => ({
    listLibraryEntries: vi.fn(async () => []),
}));

import { startInlineRename } from './outliner.js';

function createClassList() {
    const classes = new Set();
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
        tagName: String(tag || 'div').toUpperCase(),
        type: '',
        className: '',
        value: '',
        maxLength: 0,
        children: [],
        parentNode: null,
        classList: createClassList(),
        get isConnected() {
            let node = this;
            while (node) {
                if (node === root) return true;
                node = node.parentNode;
            }
            return false;
        },
        appendChild(child) {
            child.parentNode = this;
            this.children.push(child);
            return child;
        },
        replaceWith(next) {
            if (!this.parentNode) {
                const error = new Error("Failed to execute 'replaceWith' on 'Element': The node to be replaced is not a child of this node.");
                error.name = 'NotFoundError';
                throw error;
            }
            const parent = this.parentNode;
            const index = parent.children.indexOf(this);
            if (index < 0) {
                const error = new Error("Failed to execute 'replaceWith' on 'Element': The node to be replaced is not a child of this node.");
                error.name = 'NotFoundError';
                throw error;
            }
            next.parentNode = parent;
            parent.children[index] = next;
            this.parentNode = null;
        },
        addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
        dispatch(type, event = {}) {
            const payload = { type, preventDefault() {}, stopPropagation() {}, ...event };
            for (const fn of listeners[type] || []) fn(payload);
        },
        focus() {},
        select() {},
    };
    return element;
}

let root;

function installDom() {
    root = createElement('div');
    globalThis.document = {
        createElement,
    };
}

describe('outliner inline rename', () => {
    beforeEach(() => {
        installDom();
    });

    afterEach(() => {
        delete globalThis.document;
    });

    it('does not throw when Enter commits a rename and blur follows on the detached input', () => {
        const button = createElement('button');
        button.textContent = 'Lamp';
        root.appendChild(button);
        const onCommit = vi.fn(() => {
            root.children = [];
        });
        startInlineRename(button, 'Lamp', onCommit);
        const input = root.children[0];
        input.value = 'Desk Lamp';
        expect(() => input.dispatch('keydown', { key: 'Enter' })).not.toThrow();
        expect(onCommit).toHaveBeenCalledWith('Desk Lamp');
        expect(() => input.dispatch('blur')).not.toThrow();
    });

    it('does not throw when Escape cancels a rename and blur follows on the detached input', () => {
        const button = createElement('button');
        button.textContent = 'Lamp';
        root.appendChild(button);
        const onCommit = vi.fn();
        startInlineRename(button, 'Lamp', onCommit);
        const input = root.children[0];
        expect(() => input.dispatch('keydown', { key: 'Escape' })).not.toThrow();
        expect(onCommit).not.toHaveBeenCalled();
        expect(root.children[0]).toBe(button);
        input.parentNode = null;
        expect(() => input.dispatch('blur')).not.toThrow();
    });

    it('lets Escape cancel even when blur fires first', async () => {
        const button = createElement('button');
        button.textContent = 'Lamp';
        root.appendChild(button);
        const onCommit = vi.fn();
        startInlineRename(button, 'Lamp', onCommit);
        const input = root.children[0];
        input.value = 'Should Cancel';
        input.dispatch('blur');
        input.dispatch('keydown', { key: 'Escape' });
        await Promise.resolve();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(onCommit).not.toHaveBeenCalled();
        expect(root.children[0]).toBe(button);
    });
});
