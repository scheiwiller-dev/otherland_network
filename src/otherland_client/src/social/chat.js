/** In-world chat, direct messages, and PeerJS chat/presence handlers. */
import { Principal } from '@icp-sdk/core/principal';
import { online, setChatHandler, setPeerPresenceHandler, setDmHandler } from '../network/peermesh.js';
import { formatDmTargetLabel, isDirectMessage } from './directMessages.js';
import { showConfirmDialog, showNoticeDialog } from '../ui/dialogs.js';
import { nodeSettings } from '../runtime/nodeState.js';
import { getAdministratorActor, getUserNodeActor } from '../nodes/nodeManager.js';
import { user } from '../runtime/userState.js';
import { lookupPersonLabel } from '../identity/principalLabel.js';
import {
    CHAT_MAX_LENGTH,
    chronologicalHistory,
    formatChatSender,
    looksLikePrincipal,
    messageTimeMs,
    nextUnreadCount,
    presenceDiff,
    shouldCollapseChatByDefault,
    shouldHideChatSender,
    validateChatText,
} from './chatDisplay.js';
import { currentBlockedUsers, refreshBlockedUsers } from './personalBlocks.js';
import { createLogger } from '../utils/logger.js';
import { unwrapNodeResult } from '../utils/nodeResult.js';
import { showTopBarError } from '../ui/topBarStatus.js';

const log = createLogger('chat');

const nameCache = {};
let unreadCount = 0;
let chatPanelVisible = true;
let knownPeerIds = [];
let knownPlayerIds = [];
let playerSnapshotReady = false;
let chatChannel = 'room';
let dmTarget = null;
const dmMessages = [];

function chatDom() {
    return {
        panel: document.getElementById('chat'),
        body: document.getElementById('chat-body'),
        messages: document.getElementById('chat-messages'),
        input: document.getElementById('chat-input'),
        sendBtn: document.getElementById('send-chat-btn'),
        toggleBtn: document.getElementById('chat-toggle-btn'),
        badge: document.getElementById('chat-unread-badge'),
        error: document.getElementById('chat-input-error'),
        settingsToggle: document.getElementById('toggle-chat'),
        title: document.querySelector('#chat-header h3'),
        dmBar: document.getElementById('chat-dm-bar'),
        roomTab: document.getElementById('chat-room-tab'),
        dmTab: document.getElementById('chat-dm-tab'),
        moderation: document.getElementById('chat-moderation'),
    };
}

/**
 * Open direct message.
 * @param {object} options Fields: targetId, label.
 * @returns {void}
 */
export function openDirectMessage({ targetId, label }) {
    dmTarget = { targetId, label: label || targetId };
    chatChannel = 'dm';
    renderChatChrome();
    setChatPanelVisible(true);
    setChatCollapsed(false);
}

/**
 * Set chat channel.
 * @param {*} channel
 * @returns {*}
 */
export function setChatChannel(channel) {
    if (channel === 'dm' && !dmTarget) {
        setChatError('Choose DM on a friend or nearby player first.');
        chatChannel = 'room';
        renderChatChrome();
        return;
    }
    chatChannel = channel === 'dm' && dmTarget ? 'dm' : 'room';
    setChatError('');
    renderChatChrome();
}

function renderChatChrome() {
    const { title, dmBar, roomTab, dmTab, input } = chatDom();
    if (title) {
        title.textContent = chatChannel === 'dm' && dmTarget
            ? formatDmTargetLabel(dmTarget.label, dmTarget.targetId)
            : 'Group Chat';
    }
    if (dmBar) {
        dmBar.classList.toggle('hidden', !dmTarget);
        dmBar.hidden = !dmTarget;
    }
    if (roomTab) roomTab.classList.toggle('is-active', chatChannel === 'room');
    if (dmTab) {
        dmTab.classList.toggle('is-active', chatChannel === 'dm');
        dmTab.textContent = dmTarget ? `DM · ${dmTarget.label}` : 'DM';
    }
    if (input) {
        input.placeholder = chatChannel === 'dm' && dmTarget
            ? `Message ${dmTarget.label}...`
            : 'Press Enter to chat...';
    }
}

function isChatVisible() {
    const { panel, body } = chatDom();
    if (!panel || panel.style.display === 'none') return false;
    if (panel.classList.contains('chat-collapsed')) return false;
    if (body && body.classList.contains('hidden')) return false;
    return chatPanelVisible;
}

function renderUnreadBadge() {
    const { badge } = chatDom();
    if (!badge) return;
    if (unreadCount > 0 && !isChatVisible()) {
        badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
        badge.classList.remove('hidden');
    } else {
        badge.textContent = '';
        badge.classList.add('hidden');
    }
}

function setChatError(message) {
    const { error } = chatDom();
    if (!error) return;
    error.textContent = message || '';
    error.classList.toggle('hidden', !message);
}

function scrollChatToLatest() {
    const { messages } = chatDom();
    if (messages) messages.scrollTop = messages.scrollHeight;
}

async function rememberName(principalText) {
    if (!looksLikePrincipal(principalText) || nameCache[principalText]) return nameCache[principalText] || '';
    try {
        const actor = await getAdministratorActor();
        const label = await lookupPersonLabel(actor, Principal.fromText(principalText));
        if (label.secondary) nameCache[principalText] = label.primary;
    } catch (error) {
        log.warn('Could not resolve chat username:', error);
    }
    return nameCache[principalText] || '';
}

async function displayNameFor(sender) {
    const text = String(sender || '').trim();
    if (looksLikePrincipal(text)) await rememberName(text);
    return formatChatSender(text, {
        names: nameCache,
        ownPrincipal: user.getUserPrincipal(),
        ownUsername: user.getUserName(),
    });
}

function appendLine({ className, text }) {
    const { messages } = chatDom();
    if (!messages) return;
    const line = document.createElement('div');
    if (className) line.className = className;
    line.textContent = text;
    messages.appendChild(line);
    scrollChatToLatest();
}

async function renderChatMessage(message, { countUnread = false } = {}) {
    if (shouldHideChatSender(message && message.sender, currentBlockedUsers())) return;
    const time = new Date(messageTimeMs(message.timestamp)).toLocaleTimeString();
    const sender = await displayNameFor(message.sender);
    appendLine({
        className: 'chat-line',
        text: `[${time}] ${sender}: ${message.text}`,
    });
    if (countUnread) {
        unreadCount = nextUnreadCount(unreadCount, {
            chatVisible: isChatVisible(),
            incoming: true,
        });
        renderUnreadBadge();
    }
}

async function renderSystemLine(text) {
    appendLine({ className: 'chat-system', text });
    unreadCount = nextUnreadCount(unreadCount, {
        chatVisible: isChatVisible(),
        incoming: true,
    });
    renderUnreadBadge();
}

/**
 * Set chat collapsed.
 * @param {*} collapsed
 * @returns {void}
 * Side effect: Touches the DOM.
 */
export function setChatCollapsed(collapsed) {
    const { panel, toggleBtn, settingsToggle } = chatDom();
    chatPanelVisible = !collapsed;
    if (panel) panel.classList.toggle('chat-collapsed', collapsed);
    if (toggleBtn) {
        toggleBtn.textContent = collapsed ? 'Chat' : 'Hide';
        toggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    }
    if (!collapsed) {
        unreadCount = 0;
        if (panel && panel.style.display === 'none') panel.style.display = 'block';
        if (settingsToggle) settingsToggle.checked = true;
        scrollChatToLatest();
    }
    renderUnreadBadge();
}

/**
 * Set chat panel visible.
 * @param {boolean} visible
 * @returns {void}
 */
export function setChatPanelVisible(visible) {
    const { panel } = chatDom();
    if (panel) panel.style.display = visible ? 'block' : 'none';
    if (visible) {
        unreadCount = 0;
        scrollChatToLatest();
    }
    renderUnreadBadge();
}

export const chat = {
    messages: [],
    messageListeners: [],

    onMessage(callback) {
        this.messageListeners.push(callback);
    },

    async sendMessage(text) {
        if (nodeSettings.canInteract === false) {
            setChatError('Guests can look around, but chat is unavailable.');
            return false;
        }
        const checked = validateChatText(text, CHAT_MAX_LENGTH);
        if (!checked.ok) {
            setChatError(checked.error);
            return false;
        }
        setChatError('');

        const message = {
            sender: user.getUserPrincipal() || 'Anonymous',
            text: checked.text,
            timestamp: Date.now()
        };

        if (chatChannel === 'dm' && dmTarget) {
            const peerId = online.peerIdForPrincipal(dmTarget.targetId) || dmTarget.targetId;
            if (!online.connectedPeers.has(peerId)) {
                setChatError('That player is not connected for a live DM.');
                return false;
            }
            const dm = { ...message, channel: 'dm', to: dmTarget.targetId };
            online.sendDm(peerId, dm);
            dmMessages.push(dm);
            this.notifyListeners(dm);
            return true;
        }

        if (nodeSettings.nodeType === 0 || nodeSettings.nodeType === 1) {
            online.send('chat', message);
        } else {
            const actor = await getUserNodeActor();
            try {
                unwrapNodeResult(await actor.sendChatMessage(message));
            } catch (error) {
                const text = error && error.message ? error.message : 'Could not send that chat message.';
                setChatError(text);
                showTopBarError(text);
                return false;
            }
            online.send('chat', message);
        }

        this.messages.push(message);
        this.notifyListeners(message);
        return true;
    },

    receiveMessage(message) {
        if (shouldHideChatSender(message && message.sender, currentBlockedUsers())) return;
        const stamp = `${message?.sender || ''}|${message?.timestamp || ''}|${message?.text || ''}`;
        if (this.messages.some((entry) => `${entry?.sender || ''}|${entry?.timestamp || ''}|${entry?.text || ''}` === stamp)) {
            return;
        }
        if (isDirectMessage(message)) {
            dmMessages.push(message);
            if (!dmTarget) {
                dmTarget = { targetId: message.sender, label: message.sender };
            }
            this.notifyListeners(message);
            return;
        }
        this.messages.push(message);
        this.notifyListeners(message);
    },

    notifyListeners(message) {
        this.messageListeners.forEach(callback => callback(message));
    },

    async getMessageHistory() {
        if (nodeSettings.nodeType === 2 || nodeSettings.nodeType === 3) {
            const actor = await getUserNodeActor();
            const history = await actor.getChatHistory();
            this.messages = chronologicalHistory(history);
            return this.messages;
        }
        return [];
    },

    async pollNetworkHistory() {
        if (nodeSettings.nodeType !== 2 && nodeSettings.nodeType !== 3) return;
        try {
            const history = await this.getMessageHistory();
            const { messages } = chatDom();
            if (messages) messages.innerHTML = '';
            for (const message of history) {
                await renderChatMessage(message, { countUnread: false });
            }
        } catch (error) {
            log.warn('Could not refresh node chat history:', error);
        }
    },

    notePeerPresence(kind, peerId) {
        const labelPromise = displayNameFor(peerId);
        labelPromise.then((label) => {
            const verb = kind === 'left' ? 'left' : 'joined';
            renderSystemLine(`${label} ${verb}`);
        });
    },

    notePlayersPresent(playerIds) {
        const next = (playerIds || []).filter(Boolean);
        if (!playerSnapshotReady) {
            knownPlayerIds = next;
            playerSnapshotReady = true;
            return;
        }
        const { joined, left } = presenceDiff(knownPlayerIds, next);
        knownPlayerIds = next;
        joined.forEach((id) => this.notePeerPresence('joined', id));
        left.forEach((id) => this.notePeerPresence('left', id));
    },
};

async function sendFromInput() {
    const { input } = chatDom();
    if (!input) return;
    const sent = await chat.sendMessage(input.value);
    if (sent) input.value = '';
}

/**
 * Initialize chat.
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function initChat() {
    refreshBlockedUsers();
    const {
        messages: chatMessages,
        input: chatInput,
        sendBtn: sendChatBtn,
        toggleBtn,
    } = chatDom();

    const collapseByDefault = shouldCollapseChatByDefault(
        typeof window !== 'undefined' ? window.matchMedia?.bind(window) : null,
        typeof window !== 'undefined' ? window.innerWidth : 0,
    );
    setChatCollapsed(collapseByDefault);

    chat.onMessage((message) => {
        const incoming = message.sender !== (user.getUserPrincipal() || 'Anonymous');
        if (isDirectMessage(message) && chatChannel !== 'dm') {
            unreadCount = nextUnreadCount(unreadCount, {
                chatVisible: isChatVisible(),
                incoming: true,
            });
            renderUnreadBadge();
            return;
        }
        if (!isDirectMessage(message) && chatChannel === 'dm') return;
        renderChatMessage(message, { countUnread: incoming });
    });

    if (sendChatBtn) {
        sendChatBtn.addEventListener('click', () => {
            sendFromInput();
        });
    }

    if (chatInput) {
        chatInput.addEventListener('keydown', (e) => {
            if (!e || typeof e.key !== 'string') return;
            if (e.key === 'Enter') {
                e.preventDefault();
                sendFromInput().finally(() => {
                    import('../input/keys.js').then(({ keys }) => keys.clear()).catch(() => {});
                });
            }
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                chatInput.blur();
                import('../input/keys.js').then(({ keys }) => keys.clear()).catch(() => {});
            }
        });
        chatInput.addEventListener('input', () => {
            if (chatInput.value.length <= CHAT_MAX_LENGTH) setChatError('');
        });
    }

    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            const { panel } = chatDom();
            const collapsed = panel && panel.classList.contains('chat-collapsed');
            setChatCollapsed(!collapsed);
        });
    }

    const { panel } = chatDom();
    if (panel) {
        panel.addEventListener('mousedown', () => {
            if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
                document.exitPointerLock();
            }
        });
    }

    document.addEventListener('keydown', (event) => {
        if (!event || typeof event.key !== 'string' || event.key !== 'Enter') return;
        const target = event.target;
        const tag = target && target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || (target && target.isContentEditable)) return;
        const gui = document.getElementById('guiLayer');
        if (!gui || gui.style.display === 'none') return;
        event.preventDefault();
        import('../ui/gameMenu.js').then(({ unlockPointerForChat }) => {
            unlockPointerForChat();
            setChatPanelVisible(true);
            setChatCollapsed(false);
            const input = document.getElementById('chat-input');
            if (input && typeof input.focus === 'function') {
                requestAnimationFrame(() => input.focus());
            }
        });
    });

    setChatHandler((value) => chat.receiveMessage(value));
    setDmHandler((value) => chat.receiveMessage(value));
    refreshChatModeration();
    const { roomTab, dmTab } = chatDom();
    if (roomTab) roomTab.addEventListener('click', () => setChatChannel('room'));
    if (dmTab) dmTab.addEventListener('click', () => setChatChannel('dm'));
    renderChatChrome();
    setPeerPresenceHandler((kind, peerId) => {
        if (kind === 'joined') {
            if (!knownPeerIds.includes(peerId)) knownPeerIds = [...knownPeerIds, peerId];
        } else {
            knownPeerIds = knownPeerIds.filter((id) => id !== peerId);
        }
        chat.notePeerPresence(kind, peerId);
    });

    if (nodeSettings.nodeType === 2 || nodeSettings.nodeType === 3) {
        chat.getMessageHistory().then(async (history) => {
            if (chatMessages) chatMessages.innerHTML = '';
            for (const message of history) {
                await renderChatMessage(message, { countUnread: false });
            }
            scrollChatToLatest();
        }).catch((error) => {
            log.error('Failed to load chat history:', error);
        });
    }
}

/**
 * Refresh chat moderation.
 * @returns {Promise<*>}
 * Side effect: Touches the DOM.
 */
export async function refreshChatModeration() {
    const { moderation } = chatDom();
    if (!moderation) return;
    moderation.innerHTML = '';
    if (!nodeSettings.canModerate) {
        moderation.classList.add('hidden');
        return;
    }
    moderation.classList.remove('hidden');
    const title = document.createElement('div');
    title.className = 'chat-moderation-title';
    title.textContent = 'Moderation';
    moderation.appendChild(title);
    const ids = [...new Set([
        ...knownPlayerIds,
        ...knownPeerIds,
    ])].filter(Boolean);
    if (!ids.length) {
        const empty = document.createElement('div');
        empty.className = 'chat-system';
        empty.textContent = 'No visitors to moderate.';
        moderation.appendChild(empty);
        return;
    }
    for (const id of ids) {
        const row = document.createElement('div');
        row.className = 'chat-moderation-row';
        const label = document.createElement('span');
        label.textContent = await displayNameFor(id);
        const muteBtn = document.createElement('button');
        muteBtn.type = 'button';
        muteBtn.textContent = 'Mute';
        muteBtn.addEventListener('click', async () => {
            const confirmed = await showConfirmDialog({
                title: 'Mute visitor',
                message: `Mute ${label.textContent} in this node chat?`,
                confirmLabel: 'Mute',
                cancelLabel: 'Cancel',
            });
            if (!confirmed) return;
            await moderateVisitor('mute', id, label.textContent);
        });
        const kickBtn = document.createElement('button');
        kickBtn.type = 'button';
        kickBtn.textContent = 'Kick';
        kickBtn.addEventListener('click', async () => {
            const confirmed = await showConfirmDialog({
                title: 'Kick visitor',
                message: `Kick ${label.textContent} from this node?`,
                confirmLabel: 'Kick',
                cancelLabel: 'Cancel',
                danger: true,
            });
            if (!confirmed) return;
            await moderateVisitor('kick', id, label.textContent);
        });
        row.appendChild(label);
        row.appendChild(muteBtn);
        row.appendChild(kickBtn);
        moderation.appendChild(row);
    }
}

async function moderateVisitor(action, id, label) {
    try {
        if (nodeSettings.nodeType === 0 || nodeSettings.nodeType === 1) {
            if (action === 'mute') {
                const { setMutedPeers } = await import('../network/peermesh.js');
                setMutedPeers({ peerIds: [id] });
            } else {
                online.kickPeer(id);
            }
            return;
        }
        const actor = await getUserNodeActor();
        const principal = looksLikePrincipal(id) ? Principal.fromText(id) : null;
        if (!principal) {
            await showNoticeDialog({ title: 'Moderation', message: 'Could not resolve that visitor.' });
            return;
        }
        const result = action === 'mute' ? await actor.muteUser(principal) : await actor.kickUser(principal);
        if (result && typeof result === 'object' && 'err' in result) {
            await showNoticeDialog({ title: 'Moderation', message: 'Error: ' + result.err });
            return;
        }
        if (action === 'kick') {
            const peerId = online.peerIdForPrincipal(id);
            if (peerId) online.kickPeer(peerId);
        }
        await showNoticeDialog({
            title: 'Moderation',
            message: action === 'mute' ? `${label} is muted.` : `${label} was kicked.`,
        });
    } catch (error) {
        const message = error && error.message ? error.message : String(error);
        await showNoticeDialog({ title: 'Moderation', message: 'Error: ' + message });
    }
}
