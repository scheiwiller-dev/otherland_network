import { loadLocalKhets, saveLocalKhets as persistLocalKhets } from '../storage/treehouseStore.js';
import { saveTreehouseHosting, treehouseHostingOpen } from '../treehouse/treehouseHosting.js';

export const NODE_TYPE = {
    OWN_TREEHOUSE: 0,
    FRIEND_TREEHOUSE: 1,
    OWN_NODE: 2,
    OTHER_NODE: 3,
};

/** Shared connected-node and TreeHouse state. Actor and UI lifecycle stay in nodeManager. */
export const nodeSettings = {
    groundPlane: true,
    groundPlaneSize: 50,
    groundPlaneColor: 0x555555,

    localKhets: {},

    init() {
        this.localKhets = loadLocalKhets();
        this.restoreTreehouseHosting();
    },

    restoreTreehouseHosting() {
        this.peerNetworkAllowed = treehouseHostingOpen();
        this.syncHostingButtons();
        import('../treehouse/treehouseHostAd.js').then(({ advertiseTreehouseHost }) => advertiseTreehouseHost()).catch(() => {});
    },

    syncHostingButtons() {
        if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
        const toggle = document.getElementById('toggle-p2p-btn');
        const share = document.getElementById('share-th-link-btn');
        if (toggle) toggle.innerHTML = this.peerNetworkAllowed ? 'Close TreeHouse' : 'Open TreeHouse';
        if (share) share.style.display = this.peerNetworkAllowed ? 'block' : 'none';
    },

    saveLocalKhets() {
        persistLocalKhets(this.localKhets);
    },

    getLocalKhet(khetId) {
        return this.localKhets[khetId] || null;
    },

    userOwnedNodes: [],
    availableNodes: null,

    nodeId: null,
    nodeType: NODE_TYPE.OWN_TREEHOUSE,
    worldConnected: false,
    remotePeerId: null,
    remoteTreehouseLabel: null,
    nodeOwnerPrincipal: null,
    nodeRole: 'user',
    canBuild: false,
    canModerate: false,
    canInteract: true,
    canManageWorld: false,
    peerNetworkAllowed: false,
    freeAvatarChoice: true,
    standardAccessMode: 'standard',
    avatarMode: 'allow_custom',
    allowViewerOnly: true,
    standardAvatars: [],

    importNodeConfig(data) {
        this.type = data.type;
        this.nodeOwner = data.ownerUsername || data.owner;
        if (data.ownerPrincipal) this.nodeOwnerPrincipal = data.ownerPrincipal;
        if (data.ownerUsername) this.nodeOwnerUsername = data.ownerUsername;
        this.freeAvatarChoice = data.freeAvatarChoice;
        this.standardAccessMode = data.standardAccessMode;
        this.avatarMode = data.avatarMode || (data.freeAvatarChoice === false ? 'world_only' : 'allow_custom');
        this.allowViewerOnly = data.allowViewerOnly !== false;
        this.standardAvatars = Array.isArray(data.standardAvatars) ? data.standardAvatars : [];
        this.displayNodeConfig();
    },

    togglePeerNetworkAllowed() {
        this.peerNetworkAllowed = !this.peerNetworkAllowed;
        saveTreehouseHosting(this.peerNetworkAllowed);
        this.syncHostingButtons();
        this.displayNodeConfig();
        import('../ui/worldLists.js').then(({ renderWorldLists }) => renderWorldLists()).catch(() => {});
        import('../ui/appTopbar.js').then(({ refreshAppTopbar }) => refreshAppTopbar()).catch(() => {});
        import('../treehouse/treehouseHostAd.js').then(({ advertiseTreehouseHost }) => advertiseTreehouseHost()).catch(() => {});
    },

    displayNodeConfig() {
        if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
        const nodeInfo = document.getElementById('node-info');
        const connInfo = document.getElementById('conn-info');
        if (!nodeInfo || !connInfo) return;
        switch (this.nodeType) {
        case 0:
            nodeInfo.innerHTML = 'Node: My TreeHouse';
            if (this.peerNetworkAllowed) {
                document.getElementById('node-info').innerHTML = 'Node: My TreeHouse\n(open)';
            } else {
                document.getElementById('node-info').innerHTML = 'Node: My TreeHouse';
            }
            break;
        case 1:
            if (this.nodeOwner) {
                document.getElementById('node-info').innerHTML = 'Node: TreeHouse of \n\n' + this.nodeOwner;
            } else {
                document.getElementById('node-info').innerHTML = 'Node: Connecting ...';
            }
            break;
        case 2:
            document.getElementById('node-info').innerHTML = 'Node: My Node';
            break;
        case 3: {
            const match = (this.availableNodes || []).find((node) => node.canisterId === this.nodeId);
            const title = match && typeof match.title === 'string' ? match.title.trim() : '';
            const owner = this.nodeOwner || this.nodeOwnerPrincipal || match?.username || match?.owner || '';
            const label = title || (owner ? `Node of ${owner}` : 'User Node');
            document.getElementById('node-info').innerHTML = 'Node: ' + label;
            break;
        }
        case 4:
            document.getElementById('node-info').innerHTML = 'Node: Otherland Node';
            break;
        default:
        }
        document.getElementById('conn-info').innerHTML = this.nodeId;
    },
};

if (typeof document !== 'undefined') {
    nodeSettings.init();
    nodeSettings.displayNodeConfig();
}
