import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../khet/controller.js', () => ({
    khetController: { khets: {} },
}));
vi.mock('../library/store.js', () => ({
    listLibraryEntries: vi.fn(async () => []),
}));
vi.mock('./outlinerPersist.js', () => ({
    currentOutlinerFolders: () => [],
}));

import { khetController } from '../khet/controller.js';
import { renderOutliner } from './outliner.js';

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
        textContent: '',
        draggable: false,
        open: false,
        id: '',
        dataset: {},
        children: [],
        parentNode: null,
        classList: createClassList(),
        style: {},
        get isConnected() {
            let node = this;
            while (node) {
                if (node === documentRoot) return true;
                node = node.parentNode;
            }
            return false;
        },
        appendChild(child) {
            child.parentNode = this;
            this.children.push(child);
            return child;
        },
        replaceChildren(...nodes) {
            for (const child of this.children) child.parentNode = null;
            this.children = [];
            for (const node of nodes) this.appendChild(node);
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
            const payload = { type, preventDefault() {}, ...event };
            for (const fn of listeners[type] || []) fn(payload);
        },
        querySelector(selector) {
            const match = String(selector || '').match(/\[data-khet-id="([^"]+)"\]/);
            if (!match) return null;
            const walk = (node) => {
                if (node?.dataset?.khetId === match[1]) return node;
                for (const child of node.children || []) {
                    const found = walk(child);
                    if (found) return found;
                }
                return null;
            };
            return walk(this);
        },
        focus() {},
        select() {},
    };
    return element;
}

let documentRoot;
let foldersRoot;

function installDom() {
    documentRoot = createElement('div');
    foldersRoot = createElement('div');
    foldersRoot.id = 'scene-outliner-folders';
    documentRoot.appendChild(foldersRoot);
    globalThis.document = {
        createElement,
        getElementById(id) {
            if (id === 'scene-outliner-folders') return foldersRoot;
            return null;
        },
    };
}

function findKhetButton(khetId) {
    return foldersRoot.querySelector(`[data-khet-id="${khetId}"]`);
}

function findRenameInput() {
    const walk = (node) => {
        if (node?.className === 'scene-outliner-rename') return node;
        for (const child of node.children || []) {
            const found = walk(child);
            if (found) return found;
        }
        return null;
    };
    return walk(foldersRoot);
}

describe('outliner double-click rename across re-renders', () => {
    beforeEach(() => {
        installDom();
        khetController.khets = {
            'lamp-1': { khetId: 'lamp-1', label: 'Floor Lamp', khetType: 'SceneObject' },
        };
    });

    afterEach(() => {
        delete globalThis.document;
        khetController.khets = {};
    });

    it('opens inline rename after two real sequential clicks that re-render the outliner', () => {
        let selectedKhetId = '';
        const onRenameKhet = vi.fn();
        const paint = () => {
            renderOutliner({
                selectedKhetId,
                onSelect: (khetId) => {
                    selectedKhetId = khetId;
                    paint();
                },
                onRenameKhet,
            });
        };
        paint();

        const first = findKhetButton('lamp-1');
        expect(first).toBeTruthy();
        first.dispatch('click', { detail: 1 });

        const second = findKhetButton('lamp-1');
        expect(second).toBeTruthy();
        expect(second).not.toBe(first);
        expect(() => second.dispatch('click', { detail: 1 })).not.toThrow();

        const input = findRenameInput();
        expect(input).toBeTruthy();
        expect(input.tagName).toBe('INPUT');
        input.value = 'Desk Lamp';
        expect(() => input.dispatch('keydown', { key: 'Enter' })).not.toThrow();
        expect(onRenameKhet).toHaveBeenCalledWith('lamp-1', 'Desk Lamp');
    });
});
