/**
 * Place a Library catalogue entry into TreeHouse or an editable node.
 * New files are written to the Library first, then handed to the existing
 * TreeHouse cache path or the chunked node upload.
 */
import { nodeSettings } from '../runtime/nodeState.js';
import { saveTreehouseKhet } from '../khet/placeLocal.js';
import {
    LIBRARY_MESSAGES,
    buildFileEntry,
    createLibraryId,
    looksLikeGlb,
    sourceLabel,
    storageFailureMessage,
} from '../library/model.js';
import { placementActionLabel, placementTarget, placementUnavailableMessage } from '../library/placement.js';
import { resolveLibraryGlb } from '../library/resolve.js';
import { fetchRemoteGlb } from '../library/remote.js';
import {
    getLibraryBytes,
    getLibraryEntry,
    listLibraryEntries,
    saveLibraryEntry,
} from '../library/store.js';
import { degreesToRadians } from '../khet/pose.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('ui/libraryPlace');

function setPlaceMessage(text, kind) {
    const el = document.getElementById('library-place-message');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-error', kind === 'error');
    el.classList.toggle('is-ok', kind === 'ok');
}

function readPose() {
    return {
        position: [
            parseFloat(document.getElementById('pos-x').value) || 0,
            parseFloat(document.getElementById('pos-y').value) || 0,
            parseFloat(document.getElementById('pos-z').value) || 0,
        ],
        scale: [
            parseFloat(document.getElementById('scale-x').value) || 1,
            parseFloat(document.getElementById('scale-y').value) || 1,
            parseFloat(document.getElementById('scale-z').value) || 1,
        ],
        rotation: degreesToRadians([
            parseFloat(document.getElementById('rot-x')?.value) || 0,
            parseFloat(document.getElementById('rot-y')?.value) || 0,
            parseFloat(document.getElementById('rot-z')?.value) || 0,
        ]),
    };
}

function readKhetType() {
    const select = document.getElementById('khet-type');
    return select && select.value ? select.value : 'SceneObject';
}

async function rememberUrlSize(entry, byteSize) {
    if (!entry || entry.source !== 'url' || entry.byteSize === byteSize) return;
    const current = await getLibraryEntry(entry.id);
    if (!current || current.byteSize === byteSize) return;
    await saveLibraryEntry({ ...current, byteSize });
}

function reportPlace(text, kind, onMessage) {
    if (typeof onMessage === 'function') onMessage(text, kind);
    else setPlaceMessage(text, kind);
}

async function persistPlacedSceneMeta(khet) {
    if (!khet) return;
    try {
        const { khetController } = await import('../khet/controller.js');
        const { persistPlacedKhet } = await import('../editor/outlinerPersist.js');
        const { getUserNodeActor } = await import('../nodes/nodeManager.js');
        khetController.khets[khet.khetId] = khet;
        await persistPlacedKhet(khet, khetController.khets, {
            getActor: async () => getUserNodeActor(),
        });
    } catch (error) {
        log.debug('Could not persist placed object label:', error);
    }
}

async function placeBytes(bytes, entryName, onMessage, poseOverride = null, colliderMode = 'auto', textures = []) {
    const target = placementTarget(nodeSettings.nodeType, { canBuild: nodeSettings.canBuild });
    const unavailable = placementUnavailableMessage(nodeSettings.nodeType, { canBuild: nodeSettings.canBuild });
    if (!target) {
        reportPlace(unavailable, 'error', onMessage);
        return false;
    }
    const { createKhetFromBytes } = await import('../khet/create.js');
    let khet;
    try {
        khet = await createKhetFromBytes(bytes, readKhetType(), {
            ...(poseOverride || readPose()),
            colliderMode,
            textures: Array.isArray(textures) ? textures : [],
            name: entryName,
            label: entryName,
            starterId: poseOverride?.starterId || '',
            folderId: poseOverride?.folderId || '',
        });
    } catch (error) {
        log.error('Library place parse failed:', error);
        reportPlace(LIBRARY_MESSAGES.notGlbPayload, 'error', onMessage);
        return false;
    }

    if (target === 'treehouse') {
        try {
            const { saveToCache, khetController, updateKhetTable } = await import('../world/khet.js');
            await saveTreehouseKhet(khet, { saveToCache, nodeSettings, khetController });
            await persistPlacedSceneMeta(khet);
            await updateKhetTable();
            reportPlace(`Placed ${entryName} in your TreeHouse.`, 'ok', onMessage);
            return khet;
        } catch (error) {
            log.error('Library TreeHouse place failed:', error);
            const detail = error && error.message ? error.message : 'Could not place this resource in your TreeHouse.';
            reportPlace(detail, 'error', onMessage);
            return false;
        }
    }

    try {
        const { uploadKhet } = await import('../khet/upload.js');
        await uploadKhet(khet);
        const { khetController } = await import('../khet/controller.js');
        khetController.khets[khet.khetId] = khet;
        await persistPlacedSceneMeta(khet);
        const { updateKhetTable } = await import('../world/khet.js');
        await updateKhetTable();
        reportPlace(`Added ${entryName} to this node.`, 'ok', onMessage);
        return khet;
    } catch (error) {
        log.error('Library node place failed:', error);
        const detail = error && error.message ? error.message : 'Could not upload this resource to the node.';
        reportPlace(detail, 'error', onMessage);
        return false;
    }
}

async function placeEntry(entry, onMessage, poseOverride = null) {
    const resolved = await resolveLibraryGlb(entry, {
        getBytes: getLibraryBytes,
        fetchGlb: fetchRemoteGlb,
    });
    if (!resolved.ok) {
        reportPlace(resolved.message, 'error', onMessage);
        return false;
    }
    try {
        await rememberUrlSize(entry, resolved.bytes.byteLength);
    } catch (error) {
        log.error('Library size update failed:', error);
    }
    return placeBytes(resolved.bytes, entry.name, onMessage, poseOverride);
}

/**
 * Place already-exported GLB bytes through the same TreeHouse/node pipeline.
 * Starter Kit items use this after lazy in-browser generation.
 */
export async function placeGeneratedGlb(bytes, name, { onMessage, pose, colliderMode, textures, starterId, folderId, label } = {}) {
    const unavailable = placementUnavailableMessage(nodeSettings.nodeType, { canBuild: nodeSettings.canBuild });
    if (unavailable) {
        reportPlace(unavailable, 'error', onMessage);
        return false;
    }
    if (!bytes) {
        reportPlace('Choose a Library resource to place.', 'error', onMessage);
        return false;
    }
    return placeBytes(
        bytes,
        label || name || 'resource',
        onMessage,
        { ...(pose || {}), starterId: starterId || pose?.starterId || '', folderId: folderId || pose?.folderId || '' },
        colliderMode || 'auto',
        textures || [],
    );
}

/** Place a built-in Starter Kit block without writing it to IndexedDB first. */
export async function placeStarterResource(id, { onMessage, pose, textures, label, folderId } = {}) {
    const unavailable = placementUnavailableMessage(nodeSettings.nodeType, { canBuild: nodeSettings.canBuild });
    if (unavailable) {
        reportPlace(unavailable, 'error', onMessage);
        return false;
    }
    if (!id) {
        reportPlace('Choose a Starter Kit item to place.', 'error', onMessage);
        return false;
    }
    try {
        const { getStarterGlb } = await import('../library/starter/export.js');
        const record = await getStarterGlb(id);
        return placeGeneratedGlb(record.bytes, record.name, {
            onMessage,
            pose,
            colliderMode: record.colliderMode,
            textures,
            starterId: record.id,
            folderId,
            label: label || record.name,
        });
    } catch (error) {
        log.error('Starter Kit place failed:', error);
        const detail = error && error.message ? error.message : 'Could not prepare this Starter Kit item.';
        reportPlace(detail, 'error', onMessage);
        return false;
    }
}

/** Place an existing Library resource through the same TreeHouse/node pipeline. */
export async function placeLibraryResource(id, { onMessage, pose } = {}) {
    const unavailable = placementUnavailableMessage(nodeSettings.nodeType, { canBuild: nodeSettings.canBuild });
    if (unavailable) {
        reportPlace(unavailable, 'error', onMessage);
        return false;
    }
    if (!id) {
        reportPlace('Choose a Library resource to place.', 'error', onMessage);
        return false;
    }
    const entry = await getLibraryEntry(id);
    if (!entry) {
        reportPlace('That Library resource is no longer saved on this device.', 'error', onMessage);
        await refreshLibraryPlace();
        return false;
    }
    const placed = await placeEntry(entry, onMessage, pose || null);
    await refreshLibraryPlace();
    return placed;
}

/**
 * Refresh library place.
 * @returns {Promise<*>}
 * Side effect: Touches the DOM.
 */
export async function refreshLibraryPlace() {
    const select = document.getElementById('library-place-select');
    const empty = document.getElementById('library-place-empty');
    const list = document.getElementById('library-place-list');
    const button = document.getElementById('library-place-btn');
    if (!select) return;

    const previous = select.value;
    let entries = [];
    try {
        entries = await listLibraryEntries();
    } catch (error) {
        log.error('Library place list failed:', error);
        setPlaceMessage(LIBRARY_MESSAGES.storageFailed, 'error');
        return;
    }

    select.replaceChildren();
    for (const entry of entries) {
        const option = document.createElement('option');
        option.value = entry.id;
        option.textContent = `${entry.name} (${sourceLabel(entry)})`;
        select.appendChild(option);
    }
    if (previous && entries.some((entry) => entry.id === previous)) {
        select.value = previous;
    }

    const hasEntries = entries.length > 0;
    if (empty) empty.classList.toggle('hidden', hasEntries);
    if (list) list.classList.toggle('hidden', !hasEntries);
    if (button) {
        button.textContent = placementActionLabel(nodeSettings.nodeType, { canBuild: nodeSettings.canBuild });
        button.disabled = !hasEntries || !placementTarget(nodeSettings.nodeType, { canBuild: nodeSettings.canBuild });
    }
}

async function onPlace() {
    const select = document.getElementById('library-place-select');
    await placeLibraryResource(select && select.value);
}

async function onAddAndPlace() {
    const input = document.getElementById('library-place-file');
    const nameInput = document.getElementById('library-place-name');
    const files = input && input.files ? Array.from(input.files) : [];
    if (!files.length) {
        setPlaceMessage('Choose a 3D file to add to your Library.', 'error');
        return;
    }
    let converted;
    try {
        const { convertFilesToGlb } = await import('../library/convert.js');
        converted = await convertFilesToGlb(files, {
            onStatus: (text) => setPlaceMessage(text, 'ok'),
        });
    } catch (error) {
        log.error('Library convert before place failed:', error);
        setPlaceMessage(error && error.message ? error.message : LIBRARY_MESSAGES.notGlb, 'error');
        return;
    }
    const bytes = converted.bytes;
    if (!looksLikeGlb(bytes)) {
        setPlaceMessage(LIBRARY_MESSAGES.notGlbPayload, 'error');
        return;
    }
    const entry = buildFileEntry({
        id: createLibraryId(),
        filename: converted.fileName,
        name: nameInput ? nameInput.value : '',
        byteSize: bytes.byteLength,
        now: new Date().toISOString(),
    });
    try {
        await saveLibraryEntry(entry, bytes);
    } catch (error) {
        log.error('Library save before place failed:', error);
        setPlaceMessage(storageFailureMessage(error), 'error');
        return;
    }
    if (input) input.value = '';
    if (nameInput) nameInput.value = '';
    await refreshLibraryPlace();
    const select = document.getElementById('library-place-select');
    if (select) select.value = entry.id;
    const placed = await placeBytes(bytes, entry.name);
    const warningText = converted.warnings && converted.warnings.length
        ? ` ${converted.warnings.join(' ')}`
        : '';
    if (!placed) {
        const existing = document.getElementById('library-place-message');
        const detail = existing && existing.textContent ? existing.textContent : 'It could not be placed.';
        setPlaceMessage(`Saved ${entry.name} in your Library. ${detail}${warningText}`, 'error');
        return;
    }
    if (warningText) {
        const existing = document.getElementById('library-place-message');
        const detail = existing && existing.textContent ? existing.textContent : `Placed ${entry.name}.`;
        setPlaceMessage(`${detail}${warningText}`, 'ok');
    }
}

/**
 * Initialize library place.
 * @returns {void}
 * Side effect: Touches the DOM.
 */
export function initLibraryPlace() {
    const placeBtn = document.getElementById('library-place-btn');
    const addBtn = document.getElementById('library-place-add-btn');
    if (placeBtn && placeBtn.dataset.bound !== '1') {
        placeBtn.dataset.bound = '1';
        placeBtn.addEventListener('click', () => { onPlace(); });
    }
    if (addBtn && addBtn.dataset.bound !== '1') {
        addBtn.dataset.bound = '1';
        addBtn.addEventListener('click', () => { onAddAndPlace(); });
    }
}
