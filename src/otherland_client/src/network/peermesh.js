/**
 * PeerJS mesh facade: connections, remote avatars, TreeHouse handshake, and asset sync.
 * Signaling, handshake, chunked transfer, inbound messages, and session helpers live in
 * `./peermesh/`. Callers keep importing `online` and the chat/mute handlers from here.
 */
import {
    isPeerMuted as isPeerMutedFor,
    setChatHandler,
    setDmHandler,
    setMutedPeers,
    setPeerPresenceHandler,
} from './peermesh/context.js';
import { asUint8Array } from './peermesh/codec.js';
import { handshakeMethods } from './peermesh/handshake.js';
import { messageMethods } from './peermesh/messages.js';
import { sessionMethods } from './peermesh/session.js';
import { signalingMethods } from './peermesh/signaling.js';
import { transferMethods } from './peermesh/transfer.js';

export {
    asUint8Array,
    setChatHandler,
    setDmHandler,
    setMutedPeers,
    setPeerPresenceHandler,
};

/**
 * Return whether peer muted.
 * @param {string} peerId
 * @returns {boolean}
 */
export function isPeerMuted(peerId) {
    return isPeerMutedFor(peerId, online.peerPrincipals);
}

export const online = {
    connected: false,
    quickConnect: false,
    isHosting: false,
    isJoined: false,
    ownID: "",
    remoteID: "",
    khets: {},
    screens: [],
    lights: [],
    outlinerFolders: [],
    khetSceneMeta: [],
    atmosphere: null,
    nodeConfig: null,
    behaviors: [],
    interactions: [],
    interactionStates: [],
    worldState: [],
    portals: [],
    khetLoadingProgress: 0,
    khetLoadingGoal: 0,
    khetsAreLoaded: false,
    joinRejectedReason: '',
    peer: null,
    connectedPeers: new Map(),
    remoteAvatars: new Map(),
    lastSendTime: 0,
    pendingGltfData: new Map(),
    khetGltfDataLoaded: new Map(),
    expectedChunk: null,
    requestedKhets: new Set(),
    gltfDataPromises: new Map(),
    gltfDataResolvers: new Map(),
    remoteAvatarQueue: new Map(),
    latestPositions: new Map(),
    peerPrincipals: new Map(),
    peerLabels: new Map(),
    friendPrincipals: new Set(),
    sessionPrincipals: null,
    khetQueue: [],
    currentKhetId: null,
    networkMode: false,
    peerOpenTimer: null,
    nearbyPeers: new Set(),
    lastPeerAnnounceAt: new Map(),
    pendingHostId: "",
};

Object.assign(
    online,
    signalingMethods,
    handshakeMethods,
    transferMethods,
    messageMethods,
    sessionMethods,
);
