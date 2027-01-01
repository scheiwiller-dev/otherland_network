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
    if (modal) {
        ensureOptionsHost(doc, modal);
        return modal;
    }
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

    const options = doc.createElement('div');
    options.id = 'app-dialog-options';
    options.className = 'hidden';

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
    card.appendChild(options);
    card.appendChild(actions);
    modal.appendChild(card);

    if (doc.body && typeof doc.body.appendChild === 'function') {
        doc.body.appendChild(modal);
    }
    return modal;
}

function ensureOptionsHost(doc, modal) {
    if (!modal || typeof doc.getElementById !== 'function') return doc.getElementById('app-dialog-options');
    let options = doc.getElementById('app-dialog-options');
    if (options) return options;
    if (typeof doc.createElement !== 'function') return null;
    options = doc.createElement('div');
    options.id = 'app-dialog-options';
    options.className = 'hidden';
    const card = doc.getElementById('app-dialog-card') || modal;
    const actions = doc.getElementById('app-dialog-actions');
    if (card && typeof card.appendChild === 'function') {
        if (actions && actions.parent === card && typeof card.insertBefore === 'function') {
            card.insertBefore(options, actions);
        } else {
            card.appendChild(options);
        }
    }
    return options;
}

function clearOptions(optionsEl) {
    if (!optionsEl) return;
    optionsEl.innerHTML = '';
    optionsEl.classList.add('hidden');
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
    const {
        doc,
        resolve,
        previousFocus,
        onKeyDown,
        onModalClick,
        onConfirm,
        onCancel,
        choiceButtons,
        optionsEl,
    } = active;
    active = null;
    const confirmBtn = doc.getElementById('app-dialog-confirm');
    const cancelBtn = doc.getElementById('app-dialog-cancel');
    const modal = doc.getElementById(MODAL_ID);
    if (confirmBtn) {
        confirmBtn.removeEventListener('click', onConfirm);
        confirmBtn.classList.remove('hidden');
    }
    if (cancelBtn) cancelBtn.removeEventListener('click', onCancel);
    if (modal) modal.removeEventListener('click', onModalClick);
    for (const entry of choiceButtons || []) {
        entry.button.removeEventListener('click', entry.onChoice);
    }
    clearOptions(optionsEl);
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

function openDialog({ mode, title, message, confirmLabel, cancelLabel, danger, choices, defaultValue = '' }) {
    const doc = currentDocument();
    const emptyResult = mode === 'confirm' ? false : (mode === 'pick' || mode === 'select' || mode === 'checkbox' || mode === 'prompt') ? null : undefined;
    if (!doc || typeof doc.getElementById !== 'function') {
        return Promise.resolve(emptyResult);
    }

    const modal = ensureModal(doc);
    const titleEl = doc.getElementById('app-dialog-title');
    const messageEl = doc.getElementById('app-dialog-message');
    const confirmBtn = doc.getElementById('app-dialog-confirm');
    const cancelBtn = doc.getElementById('app-dialog-cancel');
    const optionsEl = ensureOptionsHost(doc, modal);
    if (!modal || !titleEl || !messageEl || !confirmBtn) {
        return Promise.resolve(emptyResult);
    }

    bindDocument(doc);
    releasePointerLock(doc);

    const previousFocus = doc.activeElement || null;
    titleEl.textContent = title;
    messageEl.textContent = message;
    confirmBtn.textContent = confirmLabel;
    confirmBtn.classList.toggle('danger', Boolean(danger) && mode === 'confirm');
    confirmBtn.classList.toggle('hidden', mode === 'pick');
    const maintenance = /maintenance/i.test(title || '');
    modal.classList.toggle('is-maintenance', maintenance);
    const actions = doc.getElementById('app-dialog-actions');
    if (actions) {
        actions.style.display = 'flex';
        actions.style.flexDirection = maintenance ? 'row' : '';
        actions.style.flexWrap = maintenance ? 'nowrap' : '';
        actions.style.justifyContent = maintenance ? 'flex-end' : '';
        actions.style.gap = maintenance ? '10px' : '';
    }
    if (cancelBtn) {
        cancelBtn.textContent = cancelLabel;
        cancelBtn.classList.toggle('hidden', mode === 'notice');
    }
    clearOptions(optionsEl);

    return new Promise((resolve) => {
        const choiceButtons = [];
        const onConfirm = () => {
            if (mode === 'select') {
                const select = optionsEl?.querySelector?.('select');
                finish(select ? select.value : null);
                return;
            }
            if (mode === 'checkbox') {
                const boxes = optionsEl?.querySelectorAll?.('input[type="checkbox"]') || [];
                finish([...boxes].filter((box) => box.checked && !box.disabled).map((box) => box.value));
                return;
            }
            if (mode === 'prompt') {
                const input = optionsEl?.querySelector?.('#app-dialog-prompt')
                    || optionsEl?.children?.find?.((child) => child.id === 'app-dialog-prompt');
                finish(input ? String(input.value || '') : '');
                return;
            }
            finish(mode === 'confirm' ? true : undefined);
        };
        const onCancel = () => finish(mode === 'confirm' ? false : (mode === 'pick' || mode === 'select' || mode === 'checkbox' || mode === 'prompt') ? null : undefined);
        const onModalClick = (event) => {
            if (event.target === modal) onCancel();
        };
        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onCancel();
            }
        };

        if (mode === 'prompt' && optionsEl) {
            optionsEl.classList.remove('hidden');
            const input = doc.createElement('input');
            input.id = 'app-dialog-prompt';
            input.type = 'text';
            input.maxLength = 80;
            input.value = defaultValue || '';
            input.autocomplete = 'off';
            optionsEl.appendChild(input);
        }

        if (mode === 'select' && optionsEl && Array.isArray(choices)) {
            optionsEl.classList.remove('hidden');
            const select = doc.createElement('select');
            select.id = 'app-dialog-select';
            for (const choice of choices) {
                const option = doc.createElement('option');
                option.value = choice.id;
                option.textContent = choice.label;
                select.appendChild(option);
            }
            optionsEl.appendChild(select);
        }

        if (mode === 'checkbox' && optionsEl && Array.isArray(choices)) {
            optionsEl.classList.remove('hidden');
            for (const choice of choices) {
                const row = doc.createElement('label');
                row.className = 'app-dialog-check';
                const input = doc.createElement('input');
                input.type = 'checkbox';
                input.value = choice.id;
                input.checked = Boolean(choice.checked);
                input.disabled = Boolean(choice.disabled);
                const text = doc.createElement('span');
                text.textContent = choice.label;
                row.appendChild(input);
                row.appendChild(text);
                if (choice.hint) {
                    const hint = doc.createElement('small');
                    hint.className = 'app-dialog-check-hint';
                    hint.textContent = choice.hint;
                    row.appendChild(hint);
                }
                optionsEl.appendChild(row);
            }
        }

        if (mode === 'pick' && optionsEl && Array.isArray(choices)) {
            optionsEl.classList.remove('hidden');
            for (const choice of choices) {
                const button = doc.createElement('button');
                button.type = 'button';
                button.className = 'app-dialog-choice';
                button.textContent = choice.label;
                const onChoice = () => finish(choice.id);
                button.addEventListener('click', onChoice);
                choiceButtons.push({ button, onChoice });
                optionsEl.appendChild(button);
            }
        }

        active = {
            doc,
            resolve,
            previousFocus,
            onKeyDown,
            onModalClick,
            onConfirm,
            onCancel,
            choiceButtons,
            optionsEl,
        };
        confirmBtn.addEventListener('click', onConfirm);
        if (cancelBtn) cancelBtn.addEventListener('click', onCancel);
        modal.addEventListener('click', onModalClick);
        if (typeof doc.addEventListener === 'function') {
            doc.addEventListener('keydown', onKeyDown);
        }
        modal.classList.remove('hidden');
        const promptInput = mode === 'prompt'
            ? (optionsEl?.querySelector?.('#app-dialog-prompt')
                || optionsEl?.children?.find?.((child) => child.id === 'app-dialog-prompt'))
            : null;
        const focusTarget = promptInput
            || (mode === 'pick' && choiceButtons[0]
                ? choiceButtons[0].button
                : confirmBtn);
        if (focusTarget && typeof focusTarget.focus === 'function') focusTarget.focus();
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

/**
 * Pick one option. Resolves the chosen id, or null on cancel, Escape, or backdrop.
 * `choices` is `[{ id, label }]`.
 */
/** Pick from a dropdown and confirm. Resolves the chosen id, or null on cancel. */
export function showSelectDialog({
    title = 'Choose',
    message = '',
    choices = [],
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
} = {}) {
    return enqueue(() => openDialog({
        mode: 'select',
        title,
        message,
        confirmLabel,
        cancelLabel,
        danger: false,
        choices,
    }));
}

/** Multi-select checkboxes. Resolves selected ids, or null on cancel. */
export function showCheckboxDialog({
    title = 'Choose',
    message = '',
    choices = [],
    confirmLabel = 'Save',
    cancelLabel = 'Cancel',
} = {}) {
    return enqueue(() => openDialog({
        mode: 'checkbox',
        title,
        message,
        confirmLabel,
        cancelLabel,
        danger: false,
        choices,
    }));
}

/** Ask for a short text value. Resolves the string, or null on cancel. */
export function showPromptDialog({
    title = 'Rename',
    message = '',
    defaultValue = '',
    confirmLabel = 'Save',
    cancelLabel = 'Cancel',
} = {}) {
    return enqueue(() => openDialog({
        mode: 'prompt',
        title,
        message,
        confirmLabel,
        cancelLabel,
        danger: false,
        defaultValue,
    }));
}

/**
 * Show picker dialog.
 * @param {object} options Fields: title, message, choices, cancelLabel.
 * @returns {void}
 */
export function showPickerDialog({
    title = 'Choose',
    message = '',
    choices = [],
    cancelLabel = 'Cancel',
} = {}) {
    return enqueue(() => openDialog({
        mode: 'pick',
        title,
        message,
        confirmLabel: 'OK',
        cancelLabel,
        danger: false,
        choices,
    }));
}
