import * as THREE from 'three';
import { avatarState } from './avatar.js';
import { viewerState } from '../runtime/sceneContext.js';
import {
    AVATAR_PRESETS,
    appearancePayload,
    heightScale,
    loadAppearance,
    saveAppearance,
    validateAvatarBytes,
} from './appearance.js';

let current = loadAppearance();

/**
 * Current appearance.
 * @returns {object}
 */
export function currentAppearance() {
    return { ...current };
}

function tintMesh(root, look) {
    if (!root?.traverse) return;
    root.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const material = Array.isArray(child.material) ? child.material[0] : child.material;
        if (material?.color) material.color.set(look.primary);
        if (material?.emissive) material.emissive.set(look.accent);
    });
}

/**
 * Apply appearance.
 * @param {*} look
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function applyAppearance(look = current) {
    current = saveAppearance(look);
    tintMesh(avatarState.avatarMesh, current);
    const preview = document.getElementById('avatar-preview-swatch');
    if (preview) {
        preview.style.background = `linear-gradient(160deg, ${current.primary}, ${current.secondary} 55%, ${current.accent})`;
        preview.dataset.preset = current.preset;
        preview.textContent = AVATAR_PRESETS.find((item) => item.id === current.preset)?.name || 'Avatar';
    }
    import('../network/peermesh.js').then(({ online }) => {
        online?.send?.('avatar-look', appearancePayload(current));
    }).catch(() => {});
    return current;
}

/**
 * Apply remote look.
 * @param {string} peerId
 * @param {*} look
 * @returns {void}
 */
export function applyRemoteLook(peerId, look) {
    import('../network/peermesh.js').then(({ online }) => {
        const remote = online.remoteAvatars?.get(peerId);
        if (remote) remote.look = look;
        tintMesh(remote?.mesh, look);
        if (look?.displayName) online.peerLabels?.set(peerId, look.displayName);
    }).catch(() => {});
}

function buildPresetMesh(preset) {
    const group = new THREE.Group();
    const body = preset === 'orb'
        ? new THREE.SphereGeometry(0.45, 16, 12)
        : preset === 'cloak'
            ? new THREE.ConeGeometry(0.4, 1.4, 12)
            : preset === 'builder'
                ? new THREE.BoxGeometry(0.7, 1.3, 0.4)
                : new THREE.CapsuleGeometry(0.32, 0.8, 6, 12);
    group.add(new THREE.Mesh(body, new THREE.MeshStandardMaterial({ color: current.primary })));
    group.position.y = 0.9;
    return group;
}

/**
 * Use custom avatar file.
 * @param {*} file
 * @returns {Promise<object>}
 * Side effect: Mutates the Three.js or Rapier scene.
 */
export async function useCustomAvatarFile(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const check = validateAvatarBytes(bytes, file.name);
    if (!check.ok) {
        applyAppearance({ ...current, customKind: null, customName: '' });
        return { ok: false, error: check.error, appearance: current };
    }
    try {
        const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
        const loader = new GLTFLoader();
        const gltf = await loader.parseAsync(bytes.buffer);
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const scale = heightScale(size.y);
        root.scale.multiplyScalar(scale);
        if (avatarState.avatarMesh?.parent) {
            avatarState.avatarMesh.parent.add(root);
            avatarState.avatarMesh.visible = false;
        } else if (viewerState.scene) {
            viewerState.scene.add(root);
        }
        avatarState.customAvatar = root;
        return {
            ok: true,
            appearance: applyAppearance({ ...current, customKind: check.kind, customName: file.name }),
        };
    } catch {
        return {
            ok: false,
            error: 'Could not load that avatar. Using the preset instead.',
            appearance: applyAppearance({ ...current, customKind: null, customName: '' }),
        };
    }
}

/**
 * Initialize avatar customizer.
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function initAvatarCustomizer() {
    const preset = document.getElementById('avatar-preset');
    const primary = document.getElementById('avatar-color-primary');
    const secondary = document.getElementById('avatar-color-secondary');
    const accent = document.getElementById('avatar-color-accent');
    const nametag = document.getElementById('avatar-nametag');
    const name = document.getElementById('avatar-display-name');
    const file = document.getElementById('avatar-custom-file');
    const status = document.getElementById('avatar-custom-status');
    if (!preset) return;
    const write = () => {
        preset.value = current.preset;
        if (primary) primary.value = current.primary;
        if (secondary) secondary.value = current.secondary;
        if (accent) accent.value = current.accent;
        if (nametag) nametag.checked = current.nametag;
        if (name) name.value = current.displayName;
        const swatch = document.getElementById('avatar-preview-swatch');
        if (swatch && !swatch.dataset.ready) {
            swatch.dataset.ready = '1';
            const mesh = buildPresetMesh(current.preset);
            void mesh;
        }
        applyAppearance(current);
    };
    const read = () => applyAppearance({
        preset: preset.value,
        primary: primary?.value,
        secondary: secondary?.value,
        accent: accent?.value,
        nametag: nametag?.checked,
        displayName: name?.value,
        customKind: current.customKind,
        customName: current.customName,
    });
    write();
    for (const el of [preset, primary, secondary, accent, nametag, name]) {
        el?.addEventListener('change', read);
        el?.addEventListener('input', read);
    }
    file?.addEventListener('change', async () => {
        const chosen = file.files?.[0];
        if (!chosen) return;
        const result = await useCustomAvatarFile(chosen);
        if (status) status.textContent = result.ok ? `Using ${chosen.name}` : result.error;
    });
}
