/**
 * In-app Add Screen dialog. Never uses window.alert or window.prompt.
 */
import { validateScreenUrl } from '../screens/url.js';

const MODAL_ID = 'screen-add-modal';

function ensureModal(doc) {
    let modal = doc.getElementById(MODAL_ID);
    if (modal) return modal;
    modal = doc.createElement('div');
    modal.id = MODAL_ID;
    modal.className = 'hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
        <div id="screen-add-card">
            <h2>Add Screen</h2>
            <p>Place a billboard that loads a webpage or video in each visitor's browser.</p>
            <label>URL <input id="screen-add-url" type="url" placeholder="https://" autocomplete="off" spellcheck="false"></label>
            <label>Title <input id="screen-add-title" type="text" maxlength="80" placeholder="Optional label"></label>
            <label>Mode
                <select id="screen-add-mode">
                    <option value="auto">Auto</option>
                    <option value="video">Video</option>
                    <option value="webpage">Webpage</option>
                </select>
            </label>
            <p id="screen-add-error" role="alert"></p>
            <div id="screen-add-actions">
                <button type="button" id="screen-add-cancel">Cancel</button>
                <button type="button" id="screen-add-confirm">Place Screen</button>
            </div>
        </div>
    `;
    doc.body.appendChild(modal);
    return modal;
}

/**
 * Show add screen dialog.
 * @param {*} doc
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function showAddScreenDialog(doc = globalThis.document) {
    if (!doc || typeof doc.getElementById !== 'function') {
        return Promise.resolve(null);
    }
    const modal = ensureModal(doc);
    const urlInput = doc.getElementById('screen-add-url');
    const titleInput = doc.getElementById('screen-add-title');
    const modeInput = doc.getElementById('screen-add-mode');
    const errorEl = doc.getElementById('screen-add-error');
    const confirmBtn = doc.getElementById('screen-add-confirm');
    const cancelBtn = doc.getElementById('screen-add-cancel');
    if (urlInput) urlInput.value = '';
    if (titleInput) titleInput.value = '';
    if (modeInput) modeInput.value = 'auto';
    if (errorEl) errorEl.textContent = '';
    modal.classList.remove('hidden');
    urlInput?.focus?.();

    return new Promise((resolve) => {
        const finish = (value) => {
            modal.classList.add('hidden');
            confirmBtn?.removeEventListener('click', onConfirm);
            cancelBtn?.removeEventListener('click', onCancel);
            modal.removeEventListener('click', onBackdrop);
            doc.removeEventListener('keydown', onKey);
            resolve(value);
        };
        const onConfirm = () => {
            const checked = validateScreenUrl(urlInput?.value);
            if (!checked.ok) {
                if (errorEl) errorEl.textContent = checked.error;
                return;
            }
            finish({
                url: checked.url,
                title: String(titleInput?.value || '').trim(),
                mode: modeInput?.value || 'auto',
            });
        };
        const onCancel = () => finish(null);
        const onBackdrop = (event) => {
            if (event.target === modal) onCancel();
        };
        const onKey = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onCancel();
            }
            if (event.key === 'Enter' && event.target === urlInput) {
                event.preventDefault();
                onConfirm();
            }
        };
        confirmBtn?.addEventListener('click', onConfirm);
        cancelBtn?.addEventListener('click', onCancel);
        modal.addEventListener('click', onBackdrop);
        doc.addEventListener('keydown', onKey);
    });
}
