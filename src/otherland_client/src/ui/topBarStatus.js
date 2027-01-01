/**
 * Center slot of the permanent top bar.
 * Idle: empty. Busy: progress + label. Failure: dismissible error/notice.
 * Never uses browser alert().
 */

export const TOPBAR_NOTICE_MS = 4000;
export const TOPBAR_TRANSIENT_ERROR_MS = 8000;

const progressById = new Map();
let notice = null;
let errorState = null;
let clearTimer = null;
let bound = false;

function byId(id) {
    if (typeof document === 'undefined') return null;
    return document.getElementById(id);
}

function classListOf(element) {
    return element?.classList || null;
}

function clearAutoTimer() {
    if (clearTimer) {
        clearTimeout(clearTimer);
        clearTimer = null;
    }
}

function scheduleAutoClear(ms) {
    clearAutoTimer();
    const delay = Number(ms) || 0;
    if (delay <= 0 || typeof setTimeout !== 'function') return;
    clearTimer = setTimeout(() => {
        clearTimer = null;
        if (errorState?.autoClear) errorState = null;
        if (notice?.autoClear) notice = null;
        renderTopBarStatus();
    }, delay);
}

function latestProgress() {
    let latest = null;
    for (const entry of progressById.values()) latest = entry;
    return latest;
}

/** Human label such as "Downloading world… 4 / 12" or "Uploading asset… 65%". */
export function formatTopBarProgressLabel({
    label = '',
    current = null,
    total = null,
    percent = null,
} = {}) {
    const base = String(label || '').trim() || 'Working…';
    const hasCount = current != null && total != null
        && Number.isFinite(Number(current)) && Number.isFinite(Number(total)) && Number(total) > 0;
    if (hasCount) return `${base} ${Number(current)} / ${Number(total)}`;
    if (percent != null && Number.isFinite(Number(percent))) {
        return `${base} ${Math.round(Number(percent))}%`;
    }
    return base;
}

function progressPercent(entry) {
    if (!entry) return 0;
    const total = Number(entry.total);
    const current = Number(entry.current);
    if (entry.total != null && entry.current != null && Number.isFinite(total) && total > 0 && Number.isFinite(current)) {
        return Math.max(0, Math.min(100, (current / total) * 100));
    }
    if (entry.percent != null && Number.isFinite(Number(entry.percent))) {
        return Math.max(0, Math.min(100, Number(entry.percent)));
    }
    return 0;
}

function setHidden(element, hidden) {
    if (!element) return;
    if (classListOf(element)) element.classList.toggle('hidden', hidden);
    if ('hidden' in element) element.hidden = hidden;
}

/** Snapshot used by tests and callers that need the current slot state. */
export function currentTopBarStatus() {
    const progress = latestProgress();
    if (errorState) {
        return {
            mode: 'error',
            label: errorState.message,
            percent: 0,
            dismissible: errorState.dismissible !== false,
        };
    }
    if (notice) {
        return {
            mode: notice.kind === 'warning' ? 'warning' : 'notice',
            label: notice.message,
            percent: 0,
            dismissible: notice.dismissible !== false,
        };
    }
    if (progress) {
        return {
            mode: 'progress',
            id: progress.id,
            label: formatTopBarProgressLabel(progress),
            percent: progressPercent(progress),
            dismissible: false,
        };
    }
    return { mode: 'idle', label: '', percent: 0, dismissible: false };
}

/**
 * Paint the current progress, notice, or error into #app-topbar-center.
 * @returns {object} Current top-bar snapshot.
 * Side effect: Updates top-bar DOM nodes.
 */
export function renderTopBarStatus() {
    const center = byId('app-topbar-center');
    if (!center) return currentTopBarStatus();
    const snapshot = currentTopBarStatus();
    const label = byId('app-topbar-status-label');
    const track = byId('app-topbar-progress');
    const fill = byId('app-topbar-progress-fill');
    const dismiss = byId('app-topbar-status-dismiss');

    classListOf(center)?.toggle('is-idle', snapshot.mode === 'idle');
    classListOf(center)?.toggle('is-progress', snapshot.mode === 'progress');
    classListOf(center)?.toggle('is-error', snapshot.mode === 'error');
    classListOf(center)?.toggle('is-warning', snapshot.mode === 'warning');
    classListOf(center)?.toggle('is-notice', snapshot.mode === 'notice');
    center.setAttribute?.('aria-hidden', snapshot.mode === 'idle' ? 'true' : 'false');

    if (label) {
        label.textContent = snapshot.label;
        if (snapshot.label) label.setAttribute?.('title', snapshot.label);
        else label.removeAttribute?.('title');
    }
    if (snapshot.label) center.setAttribute?.('title', snapshot.label);
    else center.removeAttribute?.('title');
    const showBar = snapshot.mode === 'progress';
    setHidden(track, !showBar);
    if (fill) fill.style.width = `${showBar ? snapshot.percent : 0}%`;
    setHidden(dismiss, snapshot.mode === 'idle' || snapshot.mode === 'progress' || !snapshot.dismissible);
    return snapshot;
}

/**
 * Show or update a named progress operation.
 * Concurrent operations keep the most recently updated label.
 */
export function showTopBarProgress({
    id = 'default',
    label = 'Working…',
    current = null,
    total = null,
    percent = null,
} = {}) {
    const key = String(id || 'default');
    progressById.delete(key);
    progressById.set(key, {
        id: key,
        label,
        current,
        total,
        percent,
        updatedAt: Date.now(),
    });
    return renderTopBarStatus();
}

/**
 * Clear one named progress operation, or all progress when id is null.
 * @param {string|null} id Progress operation id.
 * @returns {object} Current top-bar snapshot.
 * Side effect: Updates #app-topbar-center.
 */
export function clearTopBarProgress(id = null) {
    if (id == null) progressById.clear();
    else progressById.delete(String(id));
    return renderTopBarStatus();
}

/**
 * Show a short notice in #app-topbar-center.
 * @param {string} message Notice text.
 * @param {object} options Fields: autoClearMs, dismissible, kind.
 * @returns {object} Current top-bar snapshot.
 * Side effect: Updates #app-topbar-center.
 */
export function showTopBarNotice(message, {
    autoClearMs = TOPBAR_NOTICE_MS,
    dismissible = true,
    kind = 'notice',
} = {}) {
    const text = String(message || '').trim();
    if (!text) return currentTopBarStatus();
    notice = {
        message: text,
        dismissible,
        kind,
        autoClear: Number(autoClearMs) > 0,
    };
    if (!errorState) scheduleAutoClear(autoClearMs);
    return renderTopBarStatus();
}

/**
 * Show a dismissible error in #app-topbar-center.
 * @param {string} message Error text.
 * @param {object} options Fields: autoClearMs, dismissible.
 * @returns {object} Current top-bar snapshot.
 * Side effect: Updates #app-topbar-center.
 */
export function showTopBarError(message, {
    autoClearMs = 0,
    dismissible = true,
} = {}) {
    const text = String(message || '').trim();
    if (!text) return currentTopBarStatus();
    errorState = {
        message: text,
        dismissible,
        autoClear: Number(autoClearMs) > 0,
    };
    scheduleAutoClear(autoClearMs);
    return renderTopBarStatus();
}

/**
 * Dismiss top bar status.
 * @returns {*}
 */
export function dismissTopBarStatus() {
    errorState = null;
    notice = null;
    clearAutoTimer();
    return renderTopBarStatus();
}

/**
 * Reset top bar status.
 * @returns {*}
 */
export function resetTopBarStatus() {
    progressById.clear();
    errorState = null;
    notice = null;
    clearAutoTimer();
    bound = false;
    return renderTopBarStatus();
}

/**
 * Initialize top bar status.
 * @returns {*}
 */
export function initTopBarStatus() {
    if (typeof document === 'undefined') return;
    const dismiss = byId('app-topbar-status-dismiss');
    if (dismiss && !bound) {
        bound = true;
        dismiss.addEventListener('click', (event) => {
            event?.preventDefault?.();
            event?.stopPropagation?.();
            dismissTopBarStatus();
        });
    }
    renderTopBarStatus();
}
