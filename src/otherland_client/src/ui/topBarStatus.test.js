import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clearTopBarProgress,
    currentTopBarStatus,
    dismissTopBarStatus,
    formatTopBarProgressLabel,
    initTopBarStatus,
    resetTopBarStatus,
    showTopBarError,
    showTopBarNotice,
    showTopBarProgress,
} from './topBarStatus.js';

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

function createElement(id) {
    const listeners = {};
    return {
        id,
        textContent: '',
        hidden: false,
        style: { width: '' },
        classList: createClassList(),
        attributes: {},
        setAttribute(name, value) { this.attributes[name] = String(value); },
        addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
        click() { (listeners.click || []).forEach((fn) => fn({ preventDefault() {}, stopPropagation() {} })); },
        removeAttribute(name) { delete this.attributes[name]; },
    };
}

function installDom() {
    const elements = {
        'app-topbar-center': createElement('app-topbar-center'),
        'app-topbar-status-label': createElement('app-topbar-status-label'),
        'app-topbar-progress': createElement('app-topbar-progress'),
        'app-topbar-progress-fill': createElement('app-topbar-progress-fill'),
        'app-topbar-status-dismiss': createElement('app-topbar-status-dismiss'),
    };
    globalThis.document = {
        getElementById: (id) => elements[id] || null,
    };
    return elements;
}

describe('top bar center status slot', () => {
    let elements;

    beforeEach(() => {
        resetTopBarStatus();
        elements = installDom();
        initTopBarStatus();
    });

    afterEach(() => {
        resetTopBarStatus();
        vi.useRealTimers();
    });

    it('stays idle and unobtrusive when nothing is syncing', () => {
        const snapshot = currentTopBarStatus();
        expect(snapshot.mode).toBe('idle');
        expect(elements['app-topbar-center'].classList.contains('is-idle')).toBe(true);
        expect(elements['app-topbar-status-label'].textContent).toBe('');
        expect(elements['app-topbar-progress'].classList.contains('hidden')).toBe(true);
    });

    it('formats counted and percent progress labels', () => {
        expect(formatTopBarProgressLabel({ label: 'Downloading world…', current: 4, total: 12 }))
            .toBe('Downloading world… 4 / 12');
        expect(formatTopBarProgressLabel({ label: 'Uploading asset…', percent: 65 }))
            .toBe('Uploading asset… 65%');
        expect(formatTopBarProgressLabel({ label: 'Syncing world state…' }))
            .toBe('Syncing world state…');
    });

    it('shows a progress bar and label while a world download is in flight', () => {
        showTopBarProgress({
            id: 'world-download',
            label: 'Downloading world…',
            current: 4,
            total: 12,
        });
        expect(currentTopBarStatus().mode).toBe('progress');
        expect(elements['app-topbar-status-label'].textContent).toBe('Downloading world… 4 / 12');
        expect(elements['app-topbar-progress'].classList.contains('hidden')).toBe(false);
        expect(elements['app-topbar-progress-fill'].style.width).toBe(`${(4 / 12) * 100}%`);
        expect(elements['app-topbar-status-dismiss'].classList.contains('hidden')).toBe(true);
    });

    it('clears progress back to idle', () => {
        showTopBarProgress({ id: 'upload', label: 'Uploading asset…', percent: 40 });
        clearTopBarProgress('upload');
        expect(currentTopBarStatus().mode).toBe('idle');
    });

    it('shows a dismissible error and restores idle after dismiss', () => {
        showTopBarError('Could not save world state.');
        expect(currentTopBarStatus().mode).toBe('error');
        expect(elements['app-topbar-status-label'].textContent).toBe('Could not save world state.');
        expect(elements['app-topbar-center'].attributes.title).toBe('Could not save world state.');
        expect(elements['app-topbar-status-label'].attributes.title).toBe('Could not save world state.');
        expect(elements['app-topbar-status-dismiss'].classList.contains('hidden')).toBe(false);
        elements['app-topbar-status-dismiss'].click();
        expect(currentTopBarStatus().mode).toBe('idle');
    });

    it('lets an error take priority over in-flight progress, then restores progress after dismiss', () => {
        showTopBarProgress({ id: 'peer', label: 'Downloading world…', percent: 20 });
        showTopBarError('TreeHouse download failed.');
        expect(currentTopBarStatus().mode).toBe('error');
        dismissTopBarStatus();
        expect(currentTopBarStatus().mode).toBe('progress');
        expect(currentTopBarStatus().label).toBe('Downloading world… 20%');
    });

    it('auto-clears transient notices', async () => {
        vi.useFakeTimers();
        showTopBarNotice('Syncing world state…', { autoClearMs: 4000 });
        expect(currentTopBarStatus().mode).toBe('notice');
        await vi.advanceTimersByTimeAsync(4000);
        expect(currentTopBarStatus().mode).toBe('idle');
    });

    it('keeps a real error until the user dismisses it', async () => {
        vi.useFakeTimers();
        showTopBarError('Could not upload this asset.');
        await vi.advanceTimersByTimeAsync(20000);
        expect(currentTopBarStatus().mode).toBe('error');
    });
});
