/**
 * Compact Material & Texture inspector for the 3D Scene Editor HUD.
 * Live preview mutates cloned materials in place; commits go through the host.
 */
import { listProceduralPresets } from '../materials/proceduralTextures.js';
import {
    CUSTOM_PRESET,
    ORIGINAL_PRESET,
    configFromPreset,
    defaultMaterialConfig,
    normalizeMaterialConfig,
    parseMaterialFromTextures,
} from '../materials/materialConfig.js';
import { compressImageFile } from '../materials/imageCompress.js';
import { showNoticeDialog } from '../ui/dialogs.js';
import {
    copyMaterialToClipboard,
    hasMaterialClipboard,
    peekMaterialClipboard,
} from '../materials/materialClipboard.js';
import {
    listTextureEntries,
    saveTextureEntry,
    touchTextureEntry,
} from '../library/textureLibrary.js';

const FIELD_IDS = {
    preset: 'scene-editor-material-preset',
    file: 'scene-editor-material-file',
    filename: 'scene-editor-material-filename',
    preview: 'scene-editor-material-preview',
    tint: 'scene-editor-material-tint',
    roughness: 'scene-editor-material-roughness',
    metalness: 'scene-editor-material-metalness',
    opacity: 'scene-editor-material-opacity',
    emissive: 'scene-editor-material-emissive',
    emissiveIntensity: 'scene-editor-material-emissive-intensity',
    repeatX: 'scene-editor-uv-repeat-x',
    repeatY: 'scene-editor-uv-repeat-y',
    offsetX: 'scene-editor-uv-offset-x',
    offsetY: 'scene-editor-uv-offset-y',
    rotation: 'scene-editor-uv-rotation',
    autoTile: 'scene-editor-uv-autotile',
};

let previewUrl = null;
let bound = false;
let applyingHud = false;

function el(id) {
    return typeof document === 'undefined' ? null : document.getElementById(id);
}

function setPanelVisible(visible) {
    const panel = el('scene-editor-material');
    if (!panel) return;
    const materialTab = typeof document === 'undefined'
        ? null
        : document.querySelector('#scene-editor-right-tabs [data-right-tab="material"]');
    const tabActive = !materialTab || materialTab.classList.contains('is-active');
    const show = Boolean(visible) && tabActive;
    panel.classList.toggle('hidden', !show);
    panel.style.display = show ? 'flex' : 'none';
    panel.dataset.available = visible ? '1' : '0';
}

function fillPresetOptions() {
    const select = el(FIELD_IDS.preset);
    if (!select || select.dataset.filled === '1') return;
    select.innerHTML = '';
    const original = document.createElement('option');
    original.value = ORIGINAL_PRESET;
    original.textContent = 'Original / None';
    select.appendChild(original);
    const custom = document.createElement('option');
    custom.value = CUSTOM_PRESET;
    custom.textContent = 'Custom Image';
    select.appendChild(custom);
    for (const preset of listProceduralPresets()) {
        const option = document.createElement('option');
        option.value = preset.id;
        option.textContent = preset.label;
        select.appendChild(option);
    }
    select.dataset.filled = '1';
}

function revokePreview() {
    if (previewUrl && typeof URL !== 'undefined') URL.revokeObjectURL(previewUrl);
    previewUrl = null;
}

export function writeMaterialHud(config, albedoBytes = null) {
    fillPresetOptions();
    const normalized = normalizeMaterialConfig(config || defaultMaterialConfig());
    applyingHud = true;
    const setValue = (id, value) => {
        const node = el(id);
        if (node) node.value = String(value);
    };
    const preset = el(FIELD_IDS.preset);
    if (preset) preset.value = normalized.customImage ? CUSTOM_PRESET : normalized.preset;
    setValue(FIELD_IDS.tint, normalized.tint);
    setValue(FIELD_IDS.roughness, normalized.roughness);
    setValue(FIELD_IDS.metalness, normalized.metalness);
    setValue(FIELD_IDS.opacity, normalized.opacity);
    setValue(FIELD_IDS.emissive, normalized.emissive);
    setValue(FIELD_IDS.emissiveIntensity, normalized.emissiveIntensity);
    setValue(FIELD_IDS.repeatX, normalized.uv.repeatX);
    setValue(FIELD_IDS.repeatY, normalized.uv.repeatY);
    setValue(FIELD_IDS.offsetX, normalized.uv.offsetX);
    setValue(FIELD_IDS.offsetY, normalized.uv.offsetY);
    setValue(FIELD_IDS.rotation, normalized.uv.rotation);
    const auto = el(FIELD_IDS.autoTile);
    if (auto) auto.checked = Boolean(normalized.uv.autoTile);
    const filename = el(FIELD_IDS.filename);
    if (filename) filename.textContent = normalized.customImage?.filename || 'No image mapped';
    const preview = el(FIELD_IDS.preview);
    revokePreview();
    if (preview) {
        if (albedoBytes && albedoBytes.byteLength && typeof Blob !== 'undefined') {
            previewUrl = URL.createObjectURL(new Blob([albedoBytes], { type: normalized.customImage?.mime || 'image/webp' }));
            preview.src = previewUrl;
            preview.classList.remove('hidden');
        } else {
            preview.removeAttribute('src');
            preview.classList.add('hidden');
        }
    }
    applyingHud = false;
}

export function readMaterialHud(fallback = defaultMaterialConfig()) {
    const num = (id, fb) => {
        const node = el(id);
        const value = node ? parseFloat(node.value) : NaN;
        return Number.isFinite(value) ? value : fb;
    };
    const presetValue = el(FIELD_IDS.preset)?.value || fallback.preset;
    const customImage = fallback.customImage || null;
    return normalizeMaterialConfig({
        preset: presetValue === CUSTOM_PRESET ? (customImage ? CUSTOM_PRESET : fallback.preset) : presetValue,
        tint: el(FIELD_IDS.tint)?.value || fallback.tint,
        roughness: num(FIELD_IDS.roughness, fallback.roughness),
        metalness: num(FIELD_IDS.metalness, fallback.metalness),
        opacity: num(FIELD_IDS.opacity, fallback.opacity),
        emissive: el(FIELD_IDS.emissive)?.value || fallback.emissive,
        emissiveIntensity: num(FIELD_IDS.emissiveIntensity, fallback.emissiveIntensity),
        uv: {
            repeatX: num(FIELD_IDS.repeatX, fallback.uv.repeatX),
            repeatY: num(FIELD_IDS.repeatY, fallback.uv.repeatY),
            offsetX: num(FIELD_IDS.offsetX, fallback.uv.offsetX),
            offsetY: num(FIELD_IDS.offsetY, fallback.uv.offsetY),
            rotation: num(FIELD_IDS.rotation, fallback.uv.rotation),
            autoTile: Boolean(el(FIELD_IDS.autoTile)?.checked),
        },
        customImage: presetValue === CUSTOM_PRESET ? customImage : (presetValue === ORIGINAL_PRESET ? null : customImage),
    });
}

export function hideMaterialInspector() {
    setPanelVisible(false);
    revokePreview();
}

export function showMaterialInspector(khet) {
    setPanelVisible(true);
    fillPresetOptions();
    const parsed = parseMaterialFromTextures(khet?.textures);
    writeMaterialHud(parsed.config || defaultMaterialConfig(), parsed.albedo);
    updateClipboardButtons();
    refreshTextureLibrary();
}

async function refreshTextureLibrary(onPick) {
    const grid = el('scene-editor-texture-grid');
    const empty = el('scene-editor-texture-empty');
    if (!grid) return;
    let entries = [];
    try {
        entries = await listTextureEntries();
    } catch {
        entries = [];
    }
    grid.replaceChildren();
    if (empty) empty.classList.toggle('hidden', entries.length > 0);
    for (const entry of entries) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'scene-editor-texture-thumb';
        button.title = entry.name;
        if (entry.bytes && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
            const img = document.createElement('img');
            img.alt = entry.name;
            img.src = URL.createObjectURL(new Blob([entry.bytes], { type: entry.mime || 'image/webp' }));
            button.appendChild(img);
        } else {
            button.textContent = entry.name;
        }
        button.addEventListener('click', async () => {
            if (typeof onPick === 'function') await onPick(entry);
        });
        grid.appendChild(button);
    }
}

function updateClipboardButtons() {
    const paste = el('scene-editor-material-paste');
    const similar = el('scene-editor-material-apply-similar');
    const ready = hasMaterialClipboard();
    if (paste) paste.disabled = !ready;
    if (similar) similar.disabled = !ready;
}

export function bindMaterialInspector({
    getState,
    onPreview,
    onCommit,
    onStatus,
    onApplySimilar,
} = {}) {
    if (bound || typeof document === 'undefined') return;
    bound = true;
    fillPresetOptions();
    updateClipboardButtons();
    refreshTextureLibrary();

    const current = () => (typeof getState === 'function' ? getState() : null);

    const preview = async () => {
        if (applyingHud) return;
        const state = current();
        if (!state) return;
        const config = readMaterialHud(state.config);
        if (typeof onPreview === 'function') await onPreview(config, state.albedo);
    };

    const commit = async (config, albedo, before) => {
        if (typeof onCommit === 'function') await onCommit(config, albedo, before);
    };

    const bindLive = (id, eventName = 'input') => {
        const node = el(id);
        if (!node) return;
        node.addEventListener(eventName, () => { preview(); });
        node.addEventListener('change', async () => {
            const state = current();
            if (!state) return;
            const before = { config: state.config, albedo: state.albedo };
            const config = readMaterialHud(state.config);
            await preview();
            await commit(config, state.albedo, before);
        });
    };

    const preset = el(FIELD_IDS.preset);
    if (preset) {
        preset.addEventListener('change', async () => {
            const state = current();
            if (!state) return;
            const before = { config: state.config, albedo: state.albedo };
            const value = preset.value;
            let config;
            let albedo = state.albedo;
            if (value === ORIGINAL_PRESET) {
                config = defaultMaterialConfig();
                albedo = null;
            } else if (value === CUSTOM_PRESET) {
                config = normalizeMaterialConfig({
                    ...state.config,
                    preset: CUSTOM_PRESET,
                    customImage: state.config.customImage || (albedo ? { filename: 'image.webp', mime: 'image/webp' } : null),
                });
            } else {
                config = configFromPreset(value, { uv: { ...state.config.uv } });
                albedo = null;
            }
            writeMaterialHud(config, albedo);
            if (typeof onPreview === 'function') await onPreview(config, albedo);
            await commit(config, albedo, before);
        });
    }

    const file = el(FIELD_IDS.file);
    if (file) {
        file.addEventListener('change', async () => {
            const state = current();
            const chosen = file.files && file.files[0];
            file.value = '';
            if (!state || !chosen) return;
            try {
                const compressed = await compressImageFile(chosen);
                const before = { config: state.config, albedo: state.albedo };
                const config = normalizeMaterialConfig({
                    ...readMaterialHud(state.config),
                    preset: CUSTOM_PRESET,
                    tint: '#ffffff',
                    customImage: { filename: compressed.filename, mime: compressed.mime },
                    roughness: 0.7,
                    metalness: 0.02,
                    opacity: 1,
                    emissive: '#000000',
                    emissiveIntensity: 0,
                    uv: { repeatX: 1, repeatY: 1, offsetX: 0, offsetY: 0, rotation: 0, autoTile: false },
                });
                writeMaterialHud(config, compressed.bytes);
                if (typeof onPreview === 'function') await onPreview(config, compressed.bytes);
                await commit(config, compressed.bytes, before);
                try {
                    await saveTextureEntry({
                        name: compressed.filename,
                        mime: compressed.mime,
                        bytes: compressed.bytes,
                    });
                    await refreshTextureLibrary(pickTexture);
                } catch {
                    // Mapping still succeeded if the reusable library could not store the image.
                }
                if (typeof onStatus === 'function') onStatus(`Mapped ${compressed.filename}`);
            } catch (error) {
                await showNoticeDialog({
                    title: 'Image',
                    message: error?.message || 'Could not map that image.',
                });
            }
        });
    }

    const pickTexture = async (entry) => {
        const state = current();
        if (!state || !entry?.bytes) return;
        const before = { config: state.config, albedo: state.albedo };
        const config = normalizeMaterialConfig({
            ...readMaterialHud(state.config),
            preset: CUSTOM_PRESET,
            tint: '#ffffff',
            customImage: { filename: entry.name, mime: entry.mime || 'image/webp' },
            roughness: 0.7,
            metalness: 0.02,
            opacity: 1,
            emissive: '#000000',
            emissiveIntensity: 0,
            uv: { repeatX: 1, repeatY: 1, offsetX: 0, offsetY: 0, rotation: 0, autoTile: false },
        });
        writeMaterialHud(config, entry.bytes);
        if (typeof onPreview === 'function') await onPreview(config, entry.bytes);
        await commit(config, entry.bytes, before);
        await touchTextureEntry(entry.hash);
        if (typeof onStatus === 'function') onStatus(`Mapped ${entry.name}`);
    };
    refreshTextureLibrary(pickTexture);

    const copyBtn = el('scene-editor-material-copy');
    if (copyBtn) {
        copyBtn.addEventListener('click', () => {
            const state = current();
            if (!state) return;
            copyMaterialToClipboard(state.config, state.albedo);
            updateClipboardButtons();
            if (typeof onStatus === 'function') onStatus('Copied material');
        });
    }

    const pasteBtn = el('scene-editor-material-paste');
    if (pasteBtn) {
        pasteBtn.addEventListener('click', async () => {
            const state = current();
            const copied = peekMaterialClipboard();
            if (!state || !copied) return;
            const before = { config: state.config, albedo: state.albedo };
            writeMaterialHud(copied.config, copied.albedo);
            if (typeof onPreview === 'function') await onPreview(copied.config, copied.albedo);
            await commit(copied.config, copied.albedo, before);
            if (typeof onStatus === 'function') onStatus('Pasted material');
        });
    }

    const similarBtn = el('scene-editor-material-apply-similar');
    if (similarBtn) {
        similarBtn.addEventListener('click', async () => {
            if (typeof onApplySimilar === 'function') await onApplySimilar();
        });
    }

    const clearBtn = el('scene-editor-material-clear');
    if (clearBtn) {
        clearBtn.addEventListener('click', async () => {
            const state = current();
            if (!state) return;
            const before = { config: state.config, albedo: state.albedo };
            const config = normalizeMaterialConfig({
                ...readMaterialHud(state.config),
                customImage: null,
                preset: state.config.preset === CUSTOM_PRESET ? ORIGINAL_PRESET : state.config.preset,
            });
            writeMaterialHud(config, null);
            if (typeof onPreview === 'function') await onPreview(config, null);
            await commit(config, null, before);
        });
    }

    const resetBtn = el('scene-editor-material-reset');
    if (resetBtn) {
        resetBtn.addEventListener('click', async () => {
            const state = current();
            if (!state) return;
            const before = { config: state.config, albedo: state.albedo };
            const config = defaultMaterialConfig();
            writeMaterialHud(config, null);
            if (typeof onPreview === 'function') await onPreview(config, null);
            await commit(config, null, before);
        });
    }

    for (const id of [
        FIELD_IDS.tint,
        FIELD_IDS.roughness,
        FIELD_IDS.metalness,
        FIELD_IDS.opacity,
        FIELD_IDS.emissive,
        FIELD_IDS.emissiveIntensity,
        FIELD_IDS.repeatX,
        FIELD_IDS.repeatY,
        FIELD_IDS.offsetX,
        FIELD_IDS.offsetY,
        FIELD_IDS.rotation,
    ]) {
        bindLive(id, id.includes('tint') || id.includes('emissive') && !id.includes('intensity') ? 'input' : 'input');
    }
    bindLive(FIELD_IDS.autoTile, 'change');
}

export function materialHudStateFromKhet(khet) {
    const parsed = parseMaterialFromTextures(khet?.textures);
    return {
        config: parsed.config || defaultMaterialConfig(),
        albedo: parsed.albedo,
    };
}
