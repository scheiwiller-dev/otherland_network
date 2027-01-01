# Otherland Network architecture

Structure-level map of the Motoko canisters and the browser client. Statements below describe what the code does today. Decision history lives in [`docs/adr/`](docs/adr/README.md). Agent workflow lives in [`AGENTS.md`](AGENTS.md).

## System overview

Two Motoko actors and one Vite client:

- `administrator` (`src/otherland_network/administrator.mo`) is the default directory, node factory, social graph, and admin surface.
- `user_node` (`src/otherland_network/user_node.mo`) is one world canister: assets, scene, sessions, moderation, portals, and optional persistent `worldState`.
- The browser client (`src/otherland_client/src/`) renders Three.js + Rapier worlds, talks to canisters over `@icp-sdk/core`, and syncs live presence over PeerJS.

Guests can walk a local TreeHouse. Signed-in users create a node, join worlds, chat, and edit scenes. Alternative directories that implement the Open Directory Standard can sit beside `administrator`; see [`docs/open-directory-standard.md`](docs/open-directory-standard.md).

Import direction in Motoko:

```
common/  ←  administrator/  ←  administrator.mo
common/  ←  user_node/      ←  user_node.mo
```

`common/` never imports an actor. `administrator/` and `user_node/` never import each other's modules. Cross-canister calls use remote actor stubs.

Client bootstrap: `index.js` loads `menu.js`, which composes UI, the viewer, chat, VR, and the editor. Scene state lives under `runtime/`.

## Motoko modules

### `src/otherland_network/common/`

Shared types, validators, and pure helpers used by both actors and by Motoko tests.

| File | Owns |
| --- | --- |
| `types.mo` | Candid/stable records, size caps, `persistStateEnabled` |
| `compare.mo` | Principal map ordering |
| `access.mo` | Owner / reader / writer / moderator / guest checks |
| `presence.mo` | Session, role, ban, blob-chunk, signaling, and portal-read caps |
| `paging.mo` | Directory pages: default 20, clamp 50 |
| `social.mo` | Username, invite, WASM, and audit-log caps |
| `worldState.mo` | Persistent interaction-state merge and per-caller rate bucket |
| `identity.mo` | Safe principal parse and reader-management checks |
| `ic_management.mo` | IC management actor view; upgrades keep Wasm memory |
| `openDirectory.mo` | Open Directory Standard defaults (`protocolVersion` `"1.1.0"`) |
| `nodeError.mo` | Human labels for `NodeError` (Motoko tests; actors do not import it) |

**Depends on:** `mo:core` and other `common/` files.  
**Must not depend on it for actor state:** nothing in `common/` holds canister heap. Actors and `administrator/` / `user_node/` may import it. Feature canisters must not import actor entrypoints.

### `src/otherland_network/administrator/`

Domain logic for the Administrator actor. Stable arrays stay on `administrator.mo` so upgrades keep the existing heap layout.

| File | Owns |
| --- | --- |
| `runtime.mo` | In-memory maps; snapshot/restore of stable arrays |
| `admin.mo` | Admin claim helpers, audit log, global blocks |
| `friends.mo` | Friends, requests, invites, personal blocks, usernames |
| `registry.mo` | Node registry, directory pages, allow-list, roles, auto-upgrade targets |
| `discovery.mo` | Presence heartbeats and TreeHouse host ads |
| `lifecycle.mo` | Provisioning costs, WASM fingerprint, install/upgrade/top-up |

**Main entry points:** called only from `administrator.mo` public methods.  
**Depends on:** `common/` and peer `administrator/` modules. `lifecycle.mo` also calls the IC management canister and remote `user_node` methods.  
**Must not depend on it:** `common/` and `user_node/`. Client code talks to the actor, not these modules.

### `src/otherland_network/user_node/`

Domain logic for one world canister. Stable scene, portal, and `worldState` stores stay on `user_node.mo`.

| File | Owns |
| --- | --- |
| `runtime.mo` | ACL, khet, blob, and player maps; snapshot/restore |
| `assets.mo` | Khet upload, chunked blobs, metadata updates |
| `moderation.mo` | ACL grants, bans, mutes, kicks, role mirrors |
| `session.mo` | Live session, chat, signaling inbox, nearby players, lifecycle settle |
| `scene.mo` | Scene validators (screens, lights, portals, avatars, …) |
| `world.mo` | Rate-limited `worldState` batch apply |

**Main entry points:** called only from `user_node.mo` public methods.  
**Depends on:** `common/` and peer `user_node/` modules.  
**Must not depend on it:** `common/` and `administrator/`.

## Canisters and callers

Query methods are IC queries (0 cycles from the caller's perspective). Update methods (`shared`) cost cycles. Full method comments live on the actor files and in the `.did` interfaces.

### `administrator`

Owns the registry, directory, node factory, WASM release, upgrades, friends, usernames, presence, TreeHouse host ads, and admin/governance tools.

**Who calls it:** the signed-in client (directory, social, node settings, presence); `user_node.joinSession` (`canPrincipalAccessNode`); deploy scripts that publish WASM.

**Queries (0 cycles):** `isAdminConfigured`, `callerIsAdmin`, `getCyclesBalance` (admin-only, else `null`), `getAllRegisteredUsers` (admin-only), `isBlocked`, `getAuditLog` (admin-only), `isFriendWith`, `getFriends`, `getPendingFriendRequests`, `getOutgoingFriendRequests`, `getBlockedUsers`, `getPendingInvitations`, `lookupInvitation`, `getNodeVisibility`, `getNodeAccessMode`, `getNodeAccessRequests`, `getNodeTitle`, `getAllowedUsers`, `getDirectoryInfo`, `listNodes`, `getNode`, `getAccessibleCanisters`, `getAccessibleCanistersWithDetails` (`cycles` is always `null`), `getCanisterId`, `getNodeAutoUpgrade`, `isUsernameTaken`, `resolveUsername`, `getUsername`, `callerCanAccessNode`, `canPrincipalAccessNode`, `getNodeRoles`, `getNodeRolesFor`, `getMyNodeRole`, `getAllowedUsersFor`, `getNodeAccessModeFor`, `getNodeTitleFor`, `getFriendPresence`, `getFriendTreehouses`.

**Update calls:** admin claim and transfer (`claimAdmin`, `setAdmin`); `getNodeStatus` (admin or that user; looks up node cycles); `topUpNodeCycles`; `blockUser`; friend/invite/block mutators; node visibility, access mode, title, allow-list, and roles; `getOwnNodeCycles` and `getOwnedNodeCycles` (caller's own node only); `requestCanister`; WASM upload and upgrades (`uploadWasmModule`, `upgradeCanister`, `upgradeNode`, `setNodeAutoUpgrade`, `upgradeAutoUpgradeNodes`); `registerUsername`; presence writes (`recordHeartbeat`, `recordPresence`, `recordTreehouseHost`).

Directory listing defaults to 20 rows (`paging.DEFAULT_PAGE`) and clamps to 50. `requestCanister` returns the existing node when the caller already has one (one node per principal). Creating a node spends Administrator cycles (`CREATE_CANISTER_CYCLES` = 1.2T) and is refused below `MIN_PROVISION_BALANCE` (2.5T).

### `user_node`

Owns one world's khets, chunked blobs, scene metadata, live sessions, moderation, portals, lifecycle, and optional persistent `worldState`.

**Who calls it:** visitors and builders in the client; `administrator` during provision, allow-list sync, visibility sync, and upgrades.

**Queries (0 cycles):** `getKhet`, `getAllKhets`, `getSceneObjectKhets`, `getBlobChunk`, `getBlobSize`, `getSessionPlayers`, `getBannedUsers`, `getMutedUsers`, `getAllPlayerPositions`, `getSignalingMessages` (returns the inbox; does not clear it), `getKhetsByType`, `backupKhets` (owner-only), `getCyclesBalance` (any caller), `getStorageUsage`, `getUsername` (owner-only), `getNearbyPlayers`, `getChatHistory`, scene getters (`getAllScreens`, `getAtmosphere`, `getWorldLights`, `getOutlinerFolders`, `getKhetSceneMeta`, `getObjectBehaviors`, `getInteractionPoints`, `getAvatarPolicy`, `getStandardAvatars`), `getWorldState`, `getPortals`, `getNodePublic`, `getWorldLifecycle`, `getLivePlayerCount`.

**Update calls:** `init` (canister-only, one-shot; still uses `assert`); `setAdministratorId`; `acceptCycles`; ACL and role mirrors; chunked upload (`initKhetUpload`, `storeBlobChunk`, `finalizeKhetUpload`, `abortKhetUpload`, `finalizeBlob`, `deleteBlob`, `clearBlobs`); `joinSession` (typed `Result<Principal, NodeError>`); `leaveSession`; moderation; `updatePosition`; `sendSignalingMessage`; khet metadata and permissions; chat; scene setters; `setWorldStateBatch`, `resetWorldState`, `deleteWorldState`; `setNodePublic`; `setPortals`; lifecycle (`beginWorldEject`, `flagWorldEditing`, `flagWorldLive`, `completeWorldEject`).

`getPortals` uses `presence.canReadPortals`: a public node is readable before join (unless banned); a private node requires `canReadWorld`. Blob chunks are at most 2_100_000 bytes and 512 chunks. Sessions cap at 128 players. `getNearbyPlayers` returns the closest N live principals, capped at 20, with no distance cutoff.

## Client folders

Each folder under `src/otherland_client/src/`:

### `avatars/`
Owns local/remote avatar meshes, world avatar policy, the join picker, custom Library avatars, name tags, and auto-step locomotion (`avatarStep.js`: 0.38 m step, 45° slope).  
**Entry points:** `avatarState`, `avatarSession`, policy/picker/persist/custom store helpers, `updateNameTags`.  
**Depends on:** `khet`, `library`, `runtime`, `storage`, `utils`.  
**Must not depend on it:** `utils`, `storage`, `library` catalogue internals. `runtime` and `avatars` already import each other.

### `behaviors/`
Owns object-behavior schema and persist helpers.  
**Entry points:** `normalizeBehavior`, canister serialize helpers, `loadBehaviorsForNode`, `persistBehaviorsForNode`.  
**Depends on:** `storage`.  
**Must not depend on it:** `storage`, `utils`. Imported by `interactions`.

### `e2e/`
Owns the localhost-only Playwright bridge (`window.__otherlandE2e`).  
**Entry points:** `shouldInstallE2eBridge`, `installE2eBridge`.  
**Depends on:** `network` and dynamic imports of runtime/nodes.  
**Must not depend on it:** production feature folders. Only `index.js` installs it.

### `editor/`
Owns the in-world 3D editor, outliner, inspectors, undo history, and cobuild helpers.  
**Entry points:** `initSceneEditor` and related enter/exit/selection APIs; outliner folder helpers used by `library`.  
**Depends on:** `entities`, `interactions`, `khet`, `library`, `lights`, `materials`, `nodes`, `portals`, `runtime`, `screens`, `storage`, `ui`, `utils`, `world`.  
**Must not depend on it:** `utils`, `storage`. `editor` and `materials` / `library` / `ui` already import each other.

### `entities/`
Owns the Replicant API v1 registry and local demo entities.  
**Entry points:** `replicantRuntime`, `Replicant`, registry helpers.  
**Depends on:** `runtime`, `utils`.  
**Must not depend on it:** `utils`. Imported by `editor`, `runtime`, `world`.

### `identity/`
Owns Internet Identity login, localhost e2e identities, username sync, and principal labels.  
**Entry points:** `initAuth`, `login`, `logout`, `user`, `localE2eIdentity`, `applyUsername`, `personLabel`.  
**Depends on:** `network`, `nodes`, `runtime`, `social`, `ui`, `utils`.  
**Must not depend on it:** `utils`. Cycles exist with `nodes` / `social` / `ui`.

### `input/`
Owns keyboard state and live HUD controls.  
**Entry points:** `keys`, `initKeys`, `initLiveControls`.  
**Depends on:** `ui`.  
**Must not depend on it:** `utils`. Imported by bootstrap, `portals`, and `ui`.

### `interactions/`
Owns interaction-point definitions, the emit bus, proximity, and the two-tier `worldState` runtime.  
**Entry points:** definition helpers, `behaviorBridge`, `worldStateRuntime`, `targetPicker`.  
**Depends on:** `behaviors`, `khet`, `runtime`, `storage`, `utils`.  
**Must not depend on it:** `utils`, `storage`. Cycles exist with `khet` / `runtime`.

### `khet/`
Owns placed-object records, chunked canister upload/download, GLB load, TreeHouse placement, and LOD bytes.  
**Entry points:** `khetController`, `uploadKhet`, `loadKhet`, `saveTreehouseKhet`, pose/label/collider helpers.  
**Depends on:** `interactions`, `library`, `materials`, `nodes`, `runtime`, `storage`, `utils`.  
**Must not depend on it:** `utils`. Many feature folders import it.

### `library/`
Owns the IndexedDB Library catalogue, format conversion, online sources, Starter Kit, and room templates. Placement copies GLB bytes into the khet / `KhetCache` path.  
**Entry points:** `store`, `resolveLibraryGlb`, remote/placement helpers, starter catalog and `spawnRoom`.  
**Depends on:** `editor`, `interactions`, `khet`, `lights`, `materials`, `runtime`, `storage`, `ui`, `utils`.  
**Must not depend on it:** `utils`, `storage`.

### `lights/`
Owns world-light definitions and persist helpers.  
**Entry points:** `normalizeWorldLight`, `loadLightsForNode`, `persistLightsForNode`.  
**Depends on:** `runtime`, `storage`.  
**Must not depend on it:** `storage`, `utils`.

### `materials/`
Owns PBR config, procedural maps, image compression, and material persist/clipboard.  
**Entry points:** `applyKhetMaterials`, `materialConfig`, `persistMaterial`, `imageCompress`.  
**Depends on:** `editor`, `khet`.  
**Must not depend on it:** `utils`. Cycles exist with `editor` / `khet`.

### `network/`
Owns replica URLs, ICP agent options, join/leave session, PeerJS mesh, and network status.  
**Entry points:** `online`, `ensureNetworkSession`, `httpAgentOptions`, `networkStatus`, `localPeerOptions`.  
**Depends on:** `avatars`, `khet`, `materials`, `nodes`, `runtime`, `storage`, `ui`, `utils`.  
**Must not depend on it:** `utils`. Signaling today is the PeerJS cloud broker (`0.peerjs.com`, overridable) plus `user_node` peer-id announce.

### `nodes/`
Owns actor construction, directory pagination, roles, cycle guards, and `joinSession` unwrap.  
**Entry points:** `getUserNodeActor`, `requestNewCanister`, `joinNetworkSession`, `DIRECTORY_PAGE_SIZE` (20), `queryUserNodePortals`, `cycleGuards`.  
**Depends on:** `identity`, `network`, `runtime`, `social`, `ui`, `utils`, `world`.  
**Must not depend on it:** `utils`.

### `portals/`
Owns portal definitions (`door` | `barrier`), planes, crossing, dialer, gun placement, public-read helper, and persist.  
**Entry points:** `normalizePortalDefinition`, `PortalManager`, `canReadNodePortals`, `queryDestinationPortals`. Runtime also exposes a facade in `runtime/portals.js`.  
**Depends on:** `input`, `nodes`, `runtime`, `storage`, `ui`, `utils`.  
**Must not depend on it:** `utils`, `storage`.

### `runtime/`
Owns the viewer, scene context, world loader, LOD streamer, portal/screen/light facades, atmosphere, instancing, spatial audio, and peer voice bridge.  
**Entry points:** `viewerState`, `worldController`, `WorldLodStreamer`, `portalRuntime`, `spatialAudio`, `peerSync`.  
**Depends on:** `avatars`, `entities`, `interactions`, `khet`, `network`, `portals`, `screens`, `storage`, `treehouse`, `utils`, `vr`, `world`.  
**Must not depend on it:** `utils`. Almost every feature folder imports `runtime`.

### `screens/`
Owns in-world screen metadata, CSS3D/video surfaces, URL checks, and persist.  
**Entry points:** definition/persist/url/lifecycle/fallback helpers.  
**Depends on:** `storage`.  
**Must not depend on it:** `storage`, `utils`.

### `social/`
Owns chat, DMs, friends, presence heartbeats, blocks, and friend-node lists.  
**Entry points:** `initChat`, `updateFriendsList`, `startPresenceHeartbeat`.  
**Depends on:** `identity`, `network`, `nodes`, `runtime`, `treehouse`, `ui`, `utils`.  
**Must not depend on it:** `utils`.

### `storage/`
Owns `KhetCache` IndexedDB (`idbCache.js`) and TreeHouse `localStorage` keys, including local `worldState`.  
**Entry points:** `getFromCache`, `saveToCache`, TreeHouse load/save helpers.  
**Depends on:** `khet`, `utils`.  
**Must not depend on it:** `utils`. Many feature folders import it.

### `styles/`
Owns SCSS partials only. Loaded through `index.scss`. No JS import graph.  
**Must not depend on it:** JS modules. Styles must not import JS.

### `treehouse/`
Owns local TreeHouse hosting (open/closed), invites, host ads, remote join wait, and visited remotes.  
**Entry points:** hosting load/save, `waitForRemoteTreehouseWorld`, invite/visited/host APIs.  
**Depends on:** `social`, `utils`, `world`.  
**Must not depend on it:** `utils`.

### `ui/`
Owns menus, auth screens, dialogs, node/TreeHouse settings, library panels, lists, and `#app-topbar-center` status.  
**Entry points:** `enterWorld`, `topBarStatus`, `authScreens`, dialogs, world lists, node settings.  
**Depends on:** a wide set of feature folders.  
**Must not depend on it:** `utils`. Many folders already import `ui` for dialogs and top-bar status.

### `utils/`
Owns logging, typed Result unwrap, retry, and SHA-256.  
**Entry points:** `createLogger`, `unwrapNodeResult`, `joinSessionErrorMessage`, `withRetry`.  
**Depends on:** nothing in the client tree.  
**Must not depend on it:** no feature folder may be imported from `utils` (currently true).

### `vr/`
Owns the WebXR session, Quest-first input maps with Vive fallbacks, locomotion prefs, spatial menu, grab, and wrist HUD.  
**Entry points:** `vrManager` (`vrui.js`).  
**Depends on:** `avatars`, `khet`, `library`, `runtime`, `storage`, `ui`, `utils`.  
**Must not depend on it:** `utils`.

### `world/`
Owns the animation loop, player movement, connection transitions, world lifecycle, and status badges.  
**Entry points:** `animator`, `applyPlayerMovement`, connection and lifecycle APIs.  
**Depends on:** `avatars`, `entities`, `identity`, `khet`, `network`, `nodes`, `runtime`, `storage`, `treehouse`, `ui`, `utils`, `vr`.  
**Must not depend on it:** `utils`.

### Top-level files
`index.js` registers the PWA, installs the e2e bridge, and maps Administrator-unreachable rejections to network status. `menu.js` is the composition root. Neither is a library for other folders.

Generated canister bindings under `src/bindings/` are produced at build time and gitignored.

## Key flows

### (a) Sign-in and identity

1. `index.js` → `menu.js` → `initAuthScreens()` (`ui/authScreens.js`).
2. `initAuth()` (`identity/user.js`) uses a localhost e2e identity when `?e2e=1&e2eUser=` is present (`identity/e2eIdentity.js`); otherwise `AuthClient` with `authClientOptions()` (`network/network.js`).
3. Sign-in calls `login()` → `authClient.signIn()` (or the e2e identity) → `invalidateActors()` → optional admin claim → username setup on the caller's node.
4. Guests skip Internet Identity, still open PeerJS, and can enter the local TreeHouse.
5. Logged-in UI opens PeerJS, restores TreeHouse hosting, friends, and the presence heartbeat.

```mermaid
sequenceDiagram
    participant UI as ui/authScreens
    participant Auth as identity/user
    participant II as Internet Identity
    participant Actors as nodes/nodeManager
    UI->>Auth: initAuth / login
    alt localhost e2e
        Auth->>Auth: localE2eIdentity
    else production
        Auth->>II: AuthClient.signIn
        II-->>Auth: delegation identity
    end
    Auth->>Actors: invalidateActors
    Auth->>UI: showLoggedInUI
```

### (b) Node creation and directory listing

1. UI create action → `requestNewCanister()` (`nodes/nodeManager.js`) → Administrator `requestCanister()`.
2. If the caller already has a node, the actor returns that principal. Otherwise it creates a canister, installs the stored WASM, calls `init`, and registers the node (default allow-list, not public).
3. Listing prefers Open Directory `listNodes(offset, limit)` (`nodes/directory/openDirectory.js`) and falls back to `getAccessibleCanisters*`.
4. Page size is 20 (`DIRECTORY_PAGE_SIZE` / `paging.DEFAULT_PAGE`). The details listing is a query and leaves `cycles` null.
5. The client then calls `getOwnNodeCycles()` and paints the balance only on nodes the signed-in principal owns (`nodes/ownedNodes.js`).

```mermaid
sequenceDiagram
    participant Client as nodes/nodeManager
    participant Admin as administrator
    participant Node as user_node
    Client->>Admin: requestCanister (update)
    Admin->>Node: create + install + init
    Admin-->>Client: ok(canisterId)
    Client->>Admin: listNodes / getAccessibleCanistersWithDetails (query, page 20)
    Admin-->>Client: page with cycles = null
    Client->>Admin: getOwnNodeCycles (update, own node only)
```

### (c) Joining a node

1. `enterWorld()` (`ui/treehouseControls.js`) for node types 2/3 calls `ensureNetworkSession()` (`network/networkSession.js`).
2. Top bar shows joining progress. `joinNetworkSession()` calls `user_node.joinSession()` and `unwrapNodeResult`.
3. `joinSession` prunes stale sessions, allows local readers/owner or asks Administrator `canPrincipalAccessNode`, requires lifecycle `#live`, checks bans/ACL, and caps the session at 128. Success is `#ok(caller)`. Failures are `#notFound`, `#conflict`, `#unauthorized`, or `#limitReached`.
4. On success the client opens PeerJS for the network, refreshes the node role, and later writes `updatePosition`.
5. Nearby PeerJS IDs are announced with `getNearbyPlayers(5)` + `sendSignalingMessage`. Friend presence uses Administrator heartbeats.

```mermaid
sequenceDiagram
    participant UI as ui/treehouseControls
    participant Session as network/networkSession
    participant Node as user_node
    participant Admin as administrator
    participant Mesh as network/peermesh
    UI->>Session: ensureNetworkSession
    Session->>Node: joinSession (update)
    Node->>Admin: canPrincipalAccessNode (query, if needed)
    Node-->>Session: ok(principal) or NodeError
    Session->>Mesh: openPeerForNetwork
    Mesh->>Node: getNearbyPlayers / sendSignalingMessage
```

### (d) Chunked asset upload and download

1. Upload (`khet/upload.js`) writes `KhetCache` first, then `initKhetUpload`. A hash hit returns `#existing(blobId)` and skips bytes.
2. New blobs upload in 2_000_000-byte chunks (`khet/chunks.js`) through `storeBlobChunk`, with bounded retries. Progress goes to `#app-topbar-center`.
3. `finalizeKhetUpload` commits the pending khet. Failure deletes the blob and aborts the pending upload.
4. Download reads IndexedDB first. A miss calls query `getBlobSize` / `getBlobChunk`, reassembles, hash-checks when a hash is present, and `saveToCache`.
5. TreeHouse guests fetch GLB bytes over PeerJS in 5 MB chunks (`network/peermesh/transfer.js`), retry missing chunks, then cache.

```mermaid
sequenceDiagram
    participant Upload as khet/upload
    participant Cache as storage/idbCache
    participant Node as user_node
    Upload->>Cache: saveToCache
    Upload->>Node: initKhetUpload
    alt hash already stored
        Node-->>Upload: existing(blobId)
    else new blob
        Node-->>Upload: new(blobId)
        loop 2 MB chunks
            Upload->>Node: storeBlobChunk
        end
        Upload->>Node: finalizeKhetUpload
    end
```

### (e) World loading

1. `enterWorld` → `worldController.loadScene` / `syncWithNode` (`runtime/worldLoader.js`).
2. Catalogue load uses `loadAllKhets({ downloadBlobs: false })`, then `WorldLodStreamer.begin` (`runtime/worldLod.js`).
3. A world is large when its AABB span is greater than `LARGE_WORLD_SPAN_M` (100). Small worlds load every non-avatar khet at full resolution.
4. Large worlds load full resolution within `FULL_RES_RADIUS_M` (100). Farther khets use `lodGltfData` when present, otherwise a proxy box (`runtime/khetProxy.js`).
5. `WorldLodStreamer.update` promotes a distant khet when it enters 100 m, and demotes a full khet only after it leaves 100 m + `FULL_RES_HYSTERESIS_M` (8). The scene editor passes `forceFull`.
6. Separate visibility culling (`runtime/largeWorld.js`) keeps small worlds (≤24 objects) fully visible and hides distant objects in larger spaces. Static repeats can batch into `InstancedMesh` (`runtime/instancing.js`).

```mermaid
sequenceDiagram
    participant Loader as runtime/worldLoader
    participant LOD as WorldLodStreamer
    participant Khet as khet/controller
    Loader->>Khet: loadAllKhets downloadBlobs=false
    Loader->>LOD: begin(playerPosition)
    alt small world or editor
        LOD->>Khet: loadFull for every khet
    else large world
        LOD->>Khet: loadFull within 100 m
        LOD->>Loader: LOD GLB or proxy beyond 100 m
    end
    loop animation frames
        LOD->>LOD: promote at 100 m / demote after 108 m
    end
```

### (f) PeerJS mesh

1. `new Peer(localPeerOptions())` uses `0.peerjs.com` unless a local override is set (`network/localDevOverrides.js`).
2. On a user node, each client announces its PeerJS id to nearby principals through `sendSignalingMessage`. Peers poll `getSignalingMessages` (query; inbox is not cleared) and dial the advertised id.
3. TreeHouse handshake: the host `greetGuest` sends init metadata (avatars, screens, atmosphere, lights, outliner, portals, behaviors, interactions, worldState). The guest can also send `request-init` (`network/peermesh/handshake.js`).
4. Asset bytes move as 5 MB PeerJS chunks with hash check and missing-chunk retry (`transfer.js`, `chunks.js`).
5. Presence and avatar pose travel as PeerJS messages. Voice uses `runtime/peerSync.js` and `THREE.PositionalAudio` (`runtime/spatialAudio.js`, `maxDistance` 25).

```mermaid
sequenceDiagram
    participant A as Client A
    participant Broker as PeerJS broker
    participant Node as user_node
    participant B as Client B
    A->>Broker: register Peer id
    B->>Broker: register Peer id
    A->>Node: sendSignalingMessage peer-announce
    B->>Node: getSignalingMessages (query)
    B->>Broker: dial A peer id
    A->>B: handshake / pose / chunks
```

### (g) Persistent worldState and Reset World State

1. An interaction opts in with `persistState: true`. Default is ephemeral (`persistStateEnabled` is false when the flag is null).
2. Ephemeral changes stay on PeerJS (`interactions/emitRuntime.js`). Persistent changes go through `worldStateRuntime` (`interactions/worldStateRuntime.js`).
3. TreeHouse host writes `localStorage` immediately (`saveTreehouseWorldState`). TreeHouse guests keep persist writes on PeerJS.
4. User nodes batch dirty entries every `WORLD_STATE_FLUSH_MS` (1800) to `setWorldStateBatch`. The canister rate-limits each caller (bucket capacity 4, refill 1/s), caps a batch at 32, and caps the store at 256. The canister does not itself read the interaction `persistState` flag; the client decides whether to write.
5. Reset World State (`ui/worldStateControls.js`) confirms in an in-app dialog, then `resetPersistentWorldState`. On a user node that calls `resetWorldState` (writer or admin). Authored defaults are restored in the scene.

### (h) Portals

1. Definitions live in `portals/definition.js`. Mode is `door` or `barrier`. Default open range is 8 m, close range 10 m.
2. `PortalManager` / `PortalPlane` open and become see-through inside range, then close and turn opaque outside range, with hysteresis in `runtime/portalMath.js`. Barrier mode uses the same plane as a seamless reality-level crossing.
3. Crossing (`portals/crossing.js`) teleports on the same node or calls `changeNode` + `enterWorld` + `applyPendingArrival` for another node.
4. Destination pickers query `getPortals` (`portals/destinationQuery.js`). Public nodes answer before join; private nodes answer only authorized readers (`portals/portalAccess.js` mirrors the canister rule).
5. Builders persist portals with `setPortals` (at most 32). TreeHouse portals persist in `localStorage`.

### (i) TreeHouse local hosting and persistence

1. Hosting open/closed is stored at `otherland:treehouseHosting` (`treehouse/treehouseHosting.js`) and restored on login.
2. Scene records persist in `storage/treehouseStore.js`: local khets, environment, portals, screens, lights, behaviors, interactions, avatar policy, outliner, lifecycle, and worldState.
3. GLB bytes live in `KhetCache` through `saveTreehouseKhet`. The Library catalogue is not stored in `KhetCache`.
4. When hosting is open, the client advertises the PeerJS id with Administrator `recordTreehouseHost`. Friends read `getFriendTreehouses`.
5. A guest joins by invite or peer id, completes the handshake, and waits in `waitForRemoteTreehouseWorld`.

### (j) Node self-upgrade and auto-upgrade

1. Node Settings (owner) calls Administrator `upgradeNode(canisterId)`, falling back to `upgradeCanister()` (`ui/nodeSettings.js`).
2. The actor allows the node owner or the Administrator admin, then upgrades with `wasm_memory_persistence = #keep` and records the WASM fingerprint.
3. The owner toggles auto-upgrade with `setNodeAutoUpgrade`. `getNodeAutoUpgrade` is a query.
4. Admin `uploadWasmModule` stores the new WASM and upgrades up to `MAX_AUTO_UPGRADE_BATCH` (25) opted-in nodes whose stored fingerprint differs. Admin `upgradeAutoUpgradeNodes` runs another batch of the same size.

```mermaid
sequenceDiagram
    participant Owner as ui/nodeSettings
    participant Admin as administrator
    participant Node as user_node
    Owner->>Admin: upgradeNode (update)
    Admin->>Node: install upgrade keep memory
    Owner->>Admin: setNodeAutoUpgrade(true)
    Admin->>Admin: uploadWasmModule
    Admin->>Node: upgrade opted-in batch (max 25)
```

### (k) Top-bar status

1. `ui/topBarStatus.js` renders into `#app-topbar-center` (label, progress fill, dismiss).
2. Modes are idle, progress, notice, warning, and error. Errors are dismissible by default.
3. Callers include world sync and LOD promotion, khet upload/download, node join, PeerJS download, node upgrade, and network failures.
4. Browser `alert` / `confirm` / `prompt` are not used. Failures that need a decision open in-app dialogs.

## Related docs

- [`AGENTS.md`](AGENTS.md) — agent checks, branch workflow, standing rules
- [`docs/adr/README.md`](docs/adr/README.md) — architecture decision records
- [`docs/open-directory-standard.md`](docs/open-directory-standard.md) — directory query interface
- [`README.md`](README.md) — product overview and setup
