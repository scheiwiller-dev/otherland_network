import { loadBookmarks, mergeDirectory, saveBookmark } from './directory.js';
import { unlockPointerForChat } from '../ui/gameMenu.js';

/**
 * List dial choices.
 * @returns {Promise<*>}
 */
export async function listDialChoices() {
    let nodes = [];
    try {
        const { destinationPreviewFor } = await import('./destinationPreview.js');
        await destinationPreviewFor('__directory__');
        const { getAccessibleCanisters } = await import('../nodes/nodeManager.js');
        const rows = await getAccessibleCanisters();
        nodes = (rows || []).map((row) => {
            const id = row?.canisterId || '';
            return row?.isPublic && id ? { id, name: row.title || id, source: 'directory' } : null;
        }).filter(Boolean);
    } catch {
        nodes = [];
    }
    return mergeDirectory({ nodes, bookmarks: loadBookmarks() });
}

/**
 * Open portal dialer.
 * @param {object} options Fields: title, offerDeploy.
 * @returns {void}
 */
export function openPortalDialer({ title = 'World Directory', offerDeploy = false } = {}) {
    return new Promise((resolve) => {
        const doc = document;
        unlockPointerForChat();
        const gameMenu = doc.getElementById('game-menu');
        if (gameMenu) gameMenu.style.display = 'none';
        doc.getElementById('portal-dialer')?.remove();
        const modal = doc.createElement('div');
        modal.id = 'portal-dialer';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        const card = doc.createElement('div');
        card.id = 'portal-dialer-card';
        const heading = doc.createElement('h2');
        heading.textContent = title;
        const lead = doc.createElement('p');
        lead.textContent = 'Pick a public world, a bookmark, or enter a node id.';
        const list = doc.createElement('div');
        list.id = 'portal-dialer-list';
        const input = doc.createElement('input');
        input.type = 'text';
        input.placeholder = 'Node or canister id';
        const close = (value) => {
            modal.remove();
            resolve(value);
        };
        listDialChoices().then((choices) => {
            if (!choices.length) {
                const empty = doc.createElement('p');
                empty.textContent = 'No public worlds are cached. Enter a node id or use a bookmark.';
                list.appendChild(empty);
            }
            for (const choice of choices) {
                const button = doc.createElement('button');
                button.type = 'button';
                const title = doc.createElement('strong');
                title.textContent = choice.name;
                const meta = doc.createElement('span');
                meta.className = 'portal-dialer-id';
                meta.textContent = choice.id !== choice.name ? `${choice.id} · ${choice.source}` : choice.source;
                button.append(title, meta);
                button.addEventListener('click', () => close(offerDeploy ? { ...choice, deploy: false } : choice));
                list.appendChild(button);
            }
        }).catch(() => {});
        const useTyped = doc.createElement('button');
        useTyped.type = 'button';
        useTyped.textContent = 'Use node id';
        useTyped.addEventListener('click', () => {
            const id = input.value.trim();
            if (!id) return;
            const entry = { id, name: id, source: 'direct' };
            saveBookmark(entry);
            close(offerDeploy ? { ...entry, deploy: false } : entry);
        });
        const deploy = doc.createElement('button');
        deploy.type = 'button';
        deploy.textContent = 'Deploy';
        deploy.hidden = !offerDeploy;
        deploy.addEventListener('click', () => {
            const id = input.value.trim();
            if (!id) return;
            const entry = { id, name: id, source: 'direct', deploy: true };
            saveBookmark(entry);
            close(entry);
        });
        const cancel = doc.createElement('button');
        cancel.type = 'button';
        cancel.textContent = 'Cancel';
        cancel.addEventListener('click', () => close(null));
        card.append(heading, lead, list, input, useTyped, deploy, cancel);
        modal.appendChild(card);
        modal.addEventListener('click', (event) => {
            if (event.target === modal) close(null);
        });
        doc.body.appendChild(modal);
    });
}
