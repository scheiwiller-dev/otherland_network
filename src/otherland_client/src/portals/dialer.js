import { loadBookmarks, mergeDirectory, saveBookmark } from './directory.js';
import { unlockPointerForChat } from '../ui/gameMenu.js';

export async function listDialChoices() {
    let nodes = [];
    try {
        const { destinationPreviewFor } = await import('./destinationPreview.js');
        await destinationPreviewFor('__directory__');
        const { getCardinalActor } = await import('../nodeManager.js');
        const actor = await getCardinalActor();
        if (actor?.getAccessibleCanisters) {
            const rows = await actor.getAccessibleCanisters();
            nodes = (rows || []).map((row) => {
                const id = typeof row?.[0]?.toText === 'function' ? row[0].toText() : String(row?.[0] || '');
                const isPublic = Boolean(row?.[2]);
                return isPublic && id ? { id, name: id, source: 'directory' } : null;
            }).filter(Boolean);
        }
    } catch {
        nodes = [];
    }
    return mergeDirectory({ nodes, bookmarks: loadBookmarks() });
}

export function openPortalDialer({ title = 'World Directory' } = {}) {
    return new Promise((resolve) => {
        const doc = document;
        unlockPointerForChat();
        const gameMenu = doc.getElementById('game-menu');
        if (gameMenu) gameMenu.style.display = 'none';
        const modal = doc.createElement('div');
        modal.id = 'portal-dialer';
        modal.setAttribute('role', 'dialog');
        modal.style.cssText = 'position:fixed;inset:0;z-index:200;display:grid;place-items:center;background:rgba(0,0,0,.55)';
        const card = doc.createElement('div');
        card.style.cssText = 'width:min(420px,92vw);max-height:80vh;overflow:auto;background:#101820;color:#e8fff8;border:1px solid #3ee0c5;padding:16px;display:grid;gap:8px';
        card.innerHTML = `<h2 style="margin:0">${title}</h2><p>Pick a public world, a bookmark, or enter a node id.</p>`;
        const list = doc.createElement('div');
        list.style.cssText = 'display:grid;gap:6px';
        const input = doc.createElement('input');
        input.type = 'text';
        input.placeholder = 'Node or canister id';
        input.style.cssText = 'padding:8px;background:#0b1218;color:#e8fff8;border:1px solid #3ee0c5';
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
                button.textContent = `${choice.name} · ${choice.source}`;
                button.addEventListener('click', () => close(choice));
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
            close(entry);
        });
        const cancel = doc.createElement('button');
        cancel.type = 'button';
        cancel.textContent = 'Cancel';
        cancel.addEventListener('click', () => close(null));
        card.append(list, input, useTyped, cancel);
        modal.appendChild(card);
        modal.addEventListener('click', (event) => {
            if (event.target === modal) close(null);
        });
        doc.body.appendChild(modal);
    });
}
