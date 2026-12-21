// chat.js
import { Principal } from '@icp-sdk/core/principal';
import { online, setChatHandler, setPeerPresenceHandler } from './peermesh.js';
import { nodeSettings } from './runtime/nodeState.js';
import { getCardinalActor, getUserNodeActor } from './nodeManager.js';
import { user } from './runtime/userState.js';
import { lookupPersonLabel } from './principalLabel.js';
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
import { createLogger } from './utils/logger.js';

const log = createLogger('chat');

const nameCache = {};
let unreadCount = 0;
let chatPanelVisible = true;
let knownPeerIds = [];
let knownPlayerIds = [];
let playerSnapshotReady = false;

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
    };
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
        const actor = await getCardinalActor();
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

        if (nodeSettings.nodeType === 0 || nodeSettings.nodeType === 1) {
            // P2P Mode
            online.send('chat', message);
        } else {
            // Canister Mode
            const actor = await getUserNodeActor();
            await actor.sendChatMessage(message);
        }

        this.messages.push(message);
        this.notifyListeners(message);
        return true;
    },

    receiveMessage(message) {
        if (shouldHideChatSender(message && message.sender, currentBlockedUsers())) return;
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
        renderChatMessage(message, { countUnread: incoming });
    });

    if (sendChatBtn) {
        sendChatBtn.addEventListener('click', () => {
            sendFromInput();
        });
    }

    if (chatInput) {
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                sendFromInput();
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
        if (!event || event.key !== 'Enter') return;
        const target = event.target;
        const tag = target && target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || (target && target.isContentEditable)) return;
        const gui = document.getElementById('guiLayer');
        if (!gui || gui.style.display === 'none') return;
        event.preventDefault();
        import('./ui/gameMenu.js').then(({ unlockPointerForChat }) => {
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
