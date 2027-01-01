/** In-app Choose Avatar modal shown before entering a world. */

import { loadCustomAvatars } from '../avatars/customStore.js';
import {
    buildJoinPickerOptions,
    loadLastAvatarPick,
    resolveRememberedPick,
    saveLastAvatarPick,
    worldPickKey,
} from '../avatars/picker.js';
import { loadWorldAvatarConfig } from '../avatars/persist.js';
import { avatarSession } from '../avatars/session.js';
import { nodeSettings } from '../runtime/nodeState.js';
import { khetController } from '../khet/controller.js';

const MODAL_ID = 'avatar-picker-modal';

function currentWorldKey() {
    return worldPickKey({ nodeType: nodeSettings.nodeType, nodeId: nodeSettings.nodeId || 'TreeHouse' });
}

async function currentPickerModel() {
    const { online } = await import('../network/peermesh.js');
    const config = await loadWorldAvatarConfig({
        nodeType: nodeSettings.nodeType,
        peerConfig: online.nodeConfig || null,
        getActor: async () => {
            const { getUserNodeActor } = await import('../nodes/nodeManager.js');
            return getUserNodeActor();
        },
    });
    avatarSession.setWorldConfig(config);
    try {
        await khetController.loadAllKhets();
    } catch {
        /* picker can still offer viewer-only */
    }
    return buildJoinPickerOptions({
        policy: config.policy,
        standardAvatars: config.standardAvatars,
        customState: loadCustomAvatars(),
        worldKhets: khetController.khets,
    });
}

function ensureModal(doc = document) {
    let modal = doc.getElementById(MODAL_ID);
    if (modal) return modal;
    modal = doc.createElement('div');
    modal.id = MODAL_ID;
    modal.className = 'hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'avatar-picker-title');
    modal.innerHTML = `
        <div id="avatar-picker-card">
            <h2 id="avatar-picker-title">Choose Avatar</h2>
            <p id="avatar-picker-lead">Pick how you want to enter this world.</p>
            <div id="avatar-picker-remembered" class="hidden"></div>
            <div id="avatar-picker-options"></div>
            <p id="avatar-picker-hint" role="status"></p>
            <label class="avatar-picker-remember"><input type="checkbox" id="avatar-picker-remember" checked> Remember this choice</label>
            <div id="avatar-picker-actions">
                <button type="button" id="avatar-picker-cancel">Cancel</button>
                <button type="button" id="avatar-picker-enter">Enter world</button>
            </div>
        </div>
    `;
    doc.body.appendChild(modal);
    return modal;
}

function renderOptions(host, options, selected) {
    host.innerHTML = '';
    for (const option of options) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'avatar-picker-option';
        button.dataset.kind = option.kind;
        button.dataset.id = option.id;
        if (selected && selected.kind === option.kind && selected.id === option.id) {
            button.classList.add('is-selected');
        }
        const title = document.createElement('strong');
        title.textContent = option.name;
        const meta = document.createElement('span');
        meta.textContent = option.kind === 'standard'
            ? 'World standard'
            : option.kind === 'custom'
                ? (option.isDefault ? 'Your default custom avatar' : 'Your custom avatar')
                : 'Explore with no avatar mesh';
        button.appendChild(title);
        button.appendChild(meta);
        host.appendChild(button);
    }
}

export async function promptJoinAvatar() {
    const built = await currentPickerModel();
    const worldKey = currentWorldKey();
    const savedPick = loadLastAvatarPick(worldKey);
    const remembered = resolveRememberedPick(savedPick, built.options, loadCustomAvatars());

    const modal = ensureModal();
    const optionsHost = document.getElementById('avatar-picker-options');
    const hint = document.getElementById('avatar-picker-hint');
    const rememberedHost = document.getElementById('avatar-picker-remembered');
    const rememberBox = document.getElementById('avatar-picker-remember');
    let selected = remembered;
    renderOptions(optionsHost, built.options, selected);
    if (hint) hint.textContent = built.customHint || '';
    if (rememberedHost) {
        rememberedHost.classList.toggle('hidden', !savedPick);
        rememberedHost.textContent = savedPick
            ? 'Last choice is ready. Enter now, or pick another avatar.'
            : '';
    }

    return new Promise((resolve) => {
        const finish = (pick) => {
            modal.classList.add('hidden');
            resolve(pick);
        };
        const onOption = (event) => {
            const button = event.target.closest?.('.avatar-picker-option');
            if (!button) return;
            selected = { kind: button.dataset.kind, id: button.dataset.id };
            renderOptions(optionsHost, built.options, selected);
        };
        const onEnter = () => {
            if (!selected) return;
            avatarSession.remember = rememberBox ? rememberBox.checked : true;
            avatarSession.setPick(selected);
            if (avatarSession.remember) saveLastAvatarPick(worldKey, selected);
            cleanup();
            finish(selected);
        };
        const onCancel = () => {
            cleanup();
            finish(null);
        };
        const cleanup = () => {
            optionsHost?.removeEventListener('click', onOption);
            document.getElementById('avatar-picker-enter')?.removeEventListener('click', onEnter);
            document.getElementById('avatar-picker-cancel')?.removeEventListener('click', onCancel);
        };
        optionsHost?.addEventListener('click', onOption);
        document.getElementById('avatar-picker-enter')?.addEventListener('click', onEnter);
        document.getElementById('avatar-picker-cancel')?.addEventListener('click', onCancel);
        modal.classList.remove('hidden');
    });
}
