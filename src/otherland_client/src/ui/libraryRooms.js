/**
 * Room Templates section of the Library tab.
 * Spawning reuses spawnRoomTemplate and the Starter Kit placement pipeline.
 */
import { listRoomTemplates } from '../library/starter/roomTemplates.js';
import { spawnRoomTemplate } from '../library/starter/spawnRoom.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('ui/libraryRooms');

let wired = false;
let selectedId = null;

function setMessage(text, kind) {
    const el = document.getElementById('library-templates-message');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-error', kind === 'error');
    el.classList.toggle('is-ok', kind === 'ok');
}

function setProgress(current, total, text) {
    const wrap = document.getElementById('library-templates-progress');
    const bar = document.getElementById('library-templates-progress-bar');
    const label = document.getElementById('library-templates-progress-label');
    if (!wrap) return;
    const active = total > 0 && current < total;
    wrap.classList.toggle('hidden', !active && !text);
    if (label) label.textContent = text || '';
    if (bar) {
        bar.max = Math.max(total, 1);
        bar.value = current;
    }
    if (!active && current >= total && total > 0) {
        wrap.classList.add('hidden');
    }
}

function markSelected() {
    document.querySelectorAll('#library-templates-list [data-id]').forEach((row) => {
        row.classList.toggle('is-selected', row.dataset.id === selectedId);
    });
}

function showDetail(template) {
    const detail = document.getElementById('library-templates-detail');
    const summary = document.getElementById('library-templates-summary');
    const meta = document.getElementById('library-templates-meta');
    if (detail) detail.classList.remove('hidden');
    if (summary) summary.textContent = template.summary;
    if (meta) meta.textContent = `${template.size} · ${template.pieceCount} Starter Kit pieces`;
}

export function renderRoomTemplateList() {
    const list = document.getElementById('library-templates-list');
    if (!list) return;
    list.replaceChildren();
    for (const template of listRoomTemplates()) {
        const card = document.createElement('article');
        card.className = 'library-template-card';
        card.dataset.id = template.id;
        card.tabIndex = 0;
        if (template.id === selectedId) card.classList.add('is-selected');
        const title = document.createElement('h3');
        title.textContent = template.name;
        const size = document.createElement('p');
        size.textContent = template.size;
        const summary = document.createElement('p');
        summary.textContent = template.summary;
        const spawn = document.createElement('button');
        spawn.type = 'button';
        spawn.textContent = 'Spawn Room';
        spawn.addEventListener('click', (event) => {
            event.stopPropagation();
            selectedId = template.id;
            markSelected();
            showDetail(template);
            spawnSelected();
        });
        card.append(title, size, summary, spawn);
        const select = () => {
            selectedId = template.id;
            markSelected();
            showDetail(template);
        };
        card.addEventListener('click', select);
        card.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                select();
            }
        });
        list.appendChild(card);
    }
}

async function spawnSelected() {
    if (!selectedId) {
        setMessage('Choose a room template to spawn.', 'error');
        return;
    }
    const origin = [
        parseFloat(document.getElementById('pos-x')?.value) || 0,
        parseFloat(document.getElementById('pos-y')?.value) || 0,
        parseFloat(document.getElementById('pos-z')?.value) || 0,
    ];
    setMessage('Preparing room template…', 'ok');
    try {
        const result = await spawnRoomTemplate(selectedId, {
            origin,
            onProgress: ({ text, current, total }) => {
                setProgress(current, total, text);
                setMessage(text, 'ok');
            },
        });
        if (result.cancelled) {
            setMessage(result.message, '');
            setProgress(0, 0, '');
            return;
        }
        setMessage(result.message, result.ok ? 'ok' : 'error');
        if (result.ok && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('otherland-room-spawned', {
                detail: { templateId: selectedId, khetIds: result.khets.map((khet) => khet.khetId) },
            }));
        }
    } catch (error) {
        log.error('Room template spawn failed:', error);
        setMessage(error?.message || 'Could not spawn this room template.', 'error');
        setProgress(0, 0, '');
    }
}

export function initLibraryRooms() {
    if (wired) return;
    wired = true;
    const spawnBtn = document.getElementById('library-templates-spawn-btn');
    if (spawnBtn) spawnBtn.addEventListener('click', () => { spawnSelected(); });
    renderRoomTemplateList();
}
