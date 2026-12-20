const MODAL_ID = 'app-dialog-modal';

let queue = Promise.resolve();
let active = null;
let boundDocument = null;

function currentDocument() {
    return typeof document === 'undefined' ? null : document;
}

function releasePointerLock(doc) {
    if (doc && doc.pointerLockElement && typeof doc.exitPointerLock === 'function') {
        doc.exitPointerLock();
    }
}

function ensureModal(doc) {
    let modal = doc.getElementById(MODAL_ID);
    if (modal) return modal;
    if (typeof doc.createElement !== 'function') return null;

    modal = doc.createElement('div');
    modal.id = MODAL_ID;
    modal.className = 'hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'app-dialog-title');
    modal.setAttribute('aria-describedby', 'app-dialog-message');

    const card = doc.createElement('div');
    card.id = 'app-dialog-card';

    const title = doc.createElement('h2');
    title.id = 'app-dialog-title';

    const message = doc.createElement('p');
    message.id = 'app-dialog-message';

    const actions = doc.createElement('div');
    actions.id = 'app-dialog-actions';

    const cancel = doc.createElement('button');
    cancel.id = 'app-dialog-cancel';
    cancel.type = 'button';

    const confirm = doc.createElement('button');
    confirm.id = 'app-dialog-confirm';
    confirm.type = 'button';

    actions.appendChild(cancel);
    actions.appendChild(confirm);
    card.appendChild(title);
    card.appendChild(message);
    card.appendChild(actions);
    modal.appendChild(card);

    if (doc.body && typeof doc.body.appendChild === 'function') {
        doc.body.appendChild(modal);
    }
    return modal;
}

function hideModal(doc) {
    const modal = doc.getElementById(MODAL_ID);
    if (modal) modal.classList.add('hidden');
}

function restoreFocus(previous) {
    if (previous && typeof previous.focus === 'function') {
        previous.focus();
    }
}

function finish(result) {
    if (!active) return;
    const { doc, resolve, previousFocus, onKeyDown, onModalClick, onConfirm, onCancel } = active;
    active = null;
    const confirmBtn = doc.getElementById('app-dialog-confirm');
    const cancelBtn = doc.getElementById('app-dialog-cancel');
    const modal = doc.getElementById(MODAL_ID);
    if (confirmBtn) confirmBtn.removeEventListener('click', onConfirm);
    if (cancelBtn) cancelBtn.removeEventListener('click', onCancel);
    if (modal) modal.removeEventListener('click', onModalClick);
    if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('keydown', onKeyDown);
    }
    hideModal(doc);
    restoreFocus(previousFocus);
    resolve(result);
}

function bindDocument(doc) {
    if (boundDocument === doc) return;
    boundDocument = doc;
}

function openDialog({ mode, title, message, confirmLabel, cancelLabel, danger }) {
    const doc = currentDocument();
    if (!doc || typeof doc.getElementById !== 'function') {
        return Promise.resolve(mode === 'confirm' ? false : undefined);
    }

    const modal = ensureModal(doc);
    const titleEl = doc.getElementById('app-dialog-title');
    const messageEl = doc.getElementById('app-dialog-message');
    const confirmBtn = doc.getElementById('app-dialog-confirm');
    const cancelBtn = doc.getElementById('app-dialog-cancel');
    if (!modal || !titleEl || !messageEl || !confirmBtn) {
        return Promise.resolve(mode === 'confirm' ? false : undefined);
    }

    bindDocument(doc);
    releasePointerLock(doc);

    const previousFocus = doc.activeElement || null;
    titleEl.textContent = title;
    messageEl.textContent = message;
    confirmBtn.textContent = confirmLabel;
    confirmBtn.classList.toggle('danger', Boolean(danger) && mode === 'confirm');
    if (cancelBtn) {
        cancelBtn.textContent = cancelLabel;
        cancelBtn.classList.toggle('hidden', mode !== 'confirm');
    }

    return new Promise((resolve) => {
        const onConfirm = () => finish(mode === 'confirm' ? true : undefined);
        const onCancel = () => finish(mode === 'confirm' ? false : undefined);
        const onModalClick = (event) => {
            if (event.target === modal) onCancel();
        };
        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onCancel();
            }
        };

        active = { doc, resolve, previousFocus, onKeyDown, onModalClick, onConfirm, onCancel };
        confirmBtn.addEventListener('click', onConfirm);
        if (cancelBtn) cancelBtn.addEventListener('click', onCancel);
        modal.addEventListener('click', onModalClick);
        if (typeof doc.addEventListener === 'function') {
            doc.addEventListener('keydown', onKeyDown);
        }
        modal.classList.remove('hidden');
        if (typeof confirmBtn.focus === 'function') confirmBtn.focus();
    });
}

function enqueue(task) {
    const run = queue.then(task, task);
    queue = run.then(() => undefined, () => undefined);
    return run;
}

/** Show a blocking notice. Closes on OK, Escape, or backdrop click. */
export function showNoticeDialog({
    title = 'Notice',
    message = '',
    buttonLabel = 'OK',
} = {}) {
    return enqueue(() => openDialog({
        mode: 'notice',
        title,
        message,
        confirmLabel: buttonLabel,
        cancelLabel: 'Cancel',
        danger: false,
    }));
}

/** Ask for confirmation. Resolves true on confirm, false on cancel, Escape, or backdrop. */
export function showConfirmDialog({
    title = 'Confirm',
    message = '',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    danger = false,
} = {}) {
    return enqueue(() => openDialog({
        mode: 'confirm',
        title,
        message,
        confirmLabel,
        cancelLabel,
        danger,
    }));
}
