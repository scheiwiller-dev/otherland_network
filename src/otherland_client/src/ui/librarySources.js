/**
 * Online Sources panel in the Library tab.
 * Imports download through the Slice 1 converter and store canonical GLB bytes.
 */
import {
    LIBRARY_MESSAGES,
    buildFileEntry,
    createLibraryId,
    looksLikeGlb,
    sanitizeTags,
    storageFailureMessage,
} from '../library/model.js';
import { saveLibraryEntry } from '../library/store.js';
import {
    getSourceApiKey,
    getSourceProvider,
    listSourceProviders,
    setSourceApiKey,
} from '../library/sources/registry.js';
import { showNoticeDialog } from './dialogs.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('ui/librarySources');

let wired = false;
let activeSourceId = 'khronos';
let results = [];

function setStatus(text, kind) {
    const el = document.getElementById('library-sources-message');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-error', kind === 'error');
    el.classList.toggle('is-ok', kind === 'ok');
}

function currentProvider() {
    return getSourceProvider(activeSourceId) || listSourceProviders()[0];
}

function renderSourceMeta() {
    const provider = currentProvider();
    const description = document.getElementById('library-sources-description');
    const keyRow = document.getElementById('library-sources-key-row');
    const keyInput = document.getElementById('library-sources-key');
    if (description) description.textContent = provider ? provider.description : '';
    if (keyRow) keyRow.classList.toggle('hidden', !(provider && provider.requiresApiKey));
    if (keyInput && provider && provider.requiresApiKey && document.activeElement !== keyInput) {
        keyInput.value = getSourceApiKey(provider.id);
    }
}

function renderResults() {
    const grid = document.getElementById('library-sources-results');
    const empty = document.getElementById('library-sources-empty');
    if (!grid) return;
    grid.replaceChildren();
    if (empty) empty.classList.toggle('hidden', results.length > 0);
    for (const item of results) {
        const card = document.createElement('article');
        card.className = 'library-source-card';
        card.dataset.id = item.id;

        if (item.thumbnail) {
            const img = document.createElement('img');
            img.src = item.thumbnail;
            img.alt = item.name;
            img.loading = 'lazy';
            card.appendChild(img);
        }

        const title = document.createElement('h4');
        title.textContent = item.name;
        const meta = document.createElement('p');
        meta.textContent = [item.license, (item.tags || []).slice(0, 3).join(', ')].filter(Boolean).join(' · ');
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Import to Library';
        button.addEventListener('click', () => { importItem(item); });
        card.append(title, meta, button);
        grid.appendChild(card);
    }
}

async function searchSources() {
    const provider = currentProvider();
    const input = document.getElementById('library-sources-query');
    const query = input ? input.value : '';
    if (!provider) return;
    if (provider.requiresApiKey && !provider.isConfigured()) {
        setStatus('Connect a free Poly Pizza API key to search this source.', 'error');
        return;
    }
    setStatus(`Searching ${provider.name}…`, 'ok');
    try {
        results = await provider.search(query, { limit: 24 });
        renderResults();
        setStatus(results.length ? `Found ${results.length} model${results.length === 1 ? '' : 's'}.` : 'No models matched that search.', results.length ? 'ok' : 'error');
    } catch (error) {
        results = [];
        renderResults();
        log.error('Online source search failed:', error);
        setStatus(error && error.message ? error.message : 'Could not search this source.', 'error');
    }
}

async function importItem(item) {
    const provider = currentProvider();
    if (!provider || !item) return;
    setStatus(`Downloading ${item.name}…`, 'ok');
    try {
        const fetched = await provider.fetchModel(item);
        const { convertFilesToGlb } = await import('../library/convert.js');
        const converted = await convertFilesToGlb(fetched.files, {
            onStatus: (text) => setStatus(text, 'ok'),
        });
        if (!looksLikeGlb(converted.bytes)) {
            setStatus(LIBRARY_MESSAGES.notGlbPayload, 'error');
            return;
        }
        const entry = buildFileEntry({
            id: createLibraryId(),
            filename: converted.fileName,
            name: item.name,
            byteSize: converted.bytes.byteLength,
            now: new Date().toISOString(),
        });
        entry.folder = provider.name;
        entry.tags = sanitizeTags([item.license, provider.id, ...(item.tags || [])]);
        await saveLibraryEntry(entry, converted.bytes);
        const warningText = converted.warnings && converted.warnings.length
            ? ` ${converted.warnings.join(' ')}`
            : '';
        const attribution = item.attribution ? ` ${item.attribution}.` : '';
        setStatus(`Imported ${entry.name} to your Library.${attribution}${warningText}`, 'ok');
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('otherland-library-imported', { detail: { id: entry.id } }));
        }
    } catch (error) {
        log.error('Online source import failed:', error);
        const message = error && error.name === 'QuotaExceededError'
            ? storageFailureMessage(error)
            : (error && error.message ? error.message : 'Could not import this model.');
        setStatus(message, 'error');
        await showNoticeDialog({ title: 'Online Sources', message });
    }
}

function saveApiKey() {
    const provider = currentProvider();
    const input = document.getElementById('library-sources-key');
    if (!provider || !provider.requiresApiKey) return;
    setSourceApiKey(provider.id, input ? input.value : '');
    if (provider.isConfigured()) {
        setStatus(`Saved the ${provider.name} API key on this device.`, 'ok');
    } else {
        setStatus('Enter a Poly Pizza API key to connect this source.', 'error');
    }
}

export function initLibrarySources() {
    if (wired) return;
    wired = true;
    const select = document.getElementById('library-sources-select');
    const searchBtn = document.getElementById('library-sources-search-btn');
    const query = document.getElementById('library-sources-query');
    const keyBtn = document.getElementById('library-sources-key-btn');

    if (select) {
        select.replaceChildren();
        for (const provider of listSourceProviders()) {
            const option = document.createElement('option');
            option.value = provider.id;
            option.textContent = provider.name;
            select.appendChild(option);
        }
        select.value = activeSourceId;
        select.addEventListener('change', () => {
            activeSourceId = select.value;
            results = [];
            renderSourceMeta();
            renderResults();
            setStatus('', '');
            if (currentProvider() && currentProvider().isConfigured() && !currentProvider().requiresApiKey) {
                searchSources();
            }
        });
    }
    if (searchBtn) searchBtn.addEventListener('click', () => { searchSources(); });
    if (query) {
        query.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                searchSources();
            }
        });
    }
    if (keyBtn) keyBtn.addEventListener('click', () => { saveApiKey(); });

    renderSourceMeta();
    renderResults();
    if (currentProvider() && currentProvider().isConfigured()) searchSources();
}

export function refreshLibrarySources() {
    renderSourceMeta();
}
