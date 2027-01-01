# `Otherland Network`

Original Idea (2021): \
https://docs.google.com/document/d/10aCnPtlk5jxao3bkXkVag74I6hlBHozo3HQKZCO9zkg/edit?usp=sharing 

Otherland Network on X: \
https://x.com/otherland_x

Otherland Network on YouTube: \
https://www.youtube.com/@Otherland_Network

`Tech Stack`

- Dfinity ICP Application (`@icp-sdk/core`, `@icp-sdk/auth`, `icp-cli`)
- Written in Motoko (`moc` 2.3.1 via `mops`) and HTML5 / Sass / JavaScript (Vite + Vitest)
- Cross-play for VR (WebXR), Desktop, and Mobile (installable PWA)
- Three.js for 3D rendering and portal render targets
- Rapier (`@dimforge/rapier3d-compat`) for 3D physics
- PeerJS for WebRTC P2P state sync and spatial voice
- Esprima for custom code parsing
- Written with assistance from Grok and Cursor

`Current Functionality`

- **Decentralized Nodes & Local TreeHouse:** Loads environments, Khet assets, and entity metadata from ICP canisters (`administrator` / `user_node`) or the local offline TreeHouse, with hash-validated IndexedDB caching (`KhetCache`) and chunked asset uploads. The built-in **Otherland** directory is the `administrator` canister. Settings can add alternative directories that implement the Open Directory Standard.
- **Asset Library & Format Pipeline:** Local IndexedDB Library with folders, tags, search/filter, drag-and-drop upload, storage usage stats, portable backup export/import, in-browser conversion of `.gltf`, `.obj`, `.fbx`, `.stl`, `.ply`, `.dae`, and `.usdz` into `.glb`, plus pluggable free online 3D sources (Khronos glTF Sample Assets, Poly Haven CC0, and optional-key Poly Pizza). A built-in **Starter Kit** generates grid-aligned floors, walls, stairs, furniture, and props as compact GLB bytes in the browser, then places them through the same Library pipeline. **Room Templates** spawn a furnished Cozy Room, Gallery Hall, Courtyard Pavilion, or Sci-Fi Deck in one click from those same blocks and procedural materials.
- **Live 3D Scene Editor & Large-World Foundations:** In-world **Edit in 3D** mode with raycast selection, Three.js `TransformControls` (Move/Rotate/Scale/Snap) backed by persisted Euler rotation metadata, live Rapier collider rebuild and per-object collider modes (`auto`, `trimesh`, `box`, `sphere`, `none`), undo/redo history, grouped Scene Outliner, Quick Library placement drawer with a Starter Kit tab, persistable sky/lighting/fog presets, open ground + toggleable edit grid, and proximity visibility streaming / `THREE.LOD` / `InstancedMesh` helpers. A **Material & Texture** inspector styles any placed object with tileable procedural PBR presets or a compressed custom image, including UV repeat/offset/rotation and auto-tile by world scale. Copy/paste materials, apply a copied look to similar objects, drop furniture to the floor, snap to a neighbouring edge, and reuse uploaded textures from a local library.
- **VR Spatial UI & Multi-Headset Input:** Semantic WebXR input action layer (Meta Quest Touch primary + HTC Vive touchpad fallback), room-scale XZ head-offset sync to the Rapier avatar and PeerJS pose, smooth + snap-turn locomotion comfort, Canvas-backed floating 3D Spatial Menu (laser-pointer hover/click and thumbstick scrolling), direct controller grab and two-handed scaling in 3D Edit Mode, 3D Library preview turntable, and a compact left-wrist HUD.
- **Unified Portals:** `WebGLRenderTarget` portal planes with virtual camera projection and oblique near-plane clipping supporting both range-gated **Node Portal Doors** (opaque and unloaded outside range, open within close proximity) and seamless invisible **Non-Euclidean Reality-Level Barriers** inside a world.
- **In-World Screens / Billboards:** Place a 3D plane that loads a live webpage or video feed directly in each visitor's browser. Only lightweight metadata (URL, mode, pose, playback flags) is stored in the TreeHouse, synced over PeerJS, or persisted on user nodes.
- **Multiplayer, Spatial Voice & Presence Radar:** WebRTC P2P avatar position/movement sync via PeerJS, `THREE.PositionalAudio` spatial WebRTC voice with microphone toggle, and a dark-glass Near-Field Presence Radar plotting remote users, portals, and entities.
- **Avatar System:** Worlds keep a curated standard-avatar list from the Library, plus owner policy for `world_only` / `allow_custom` and Viewer-only entry. Profile stores each user's custom Library avatars. Joining a world uses an in-app Choose Avatar step, remembers the last valid pick, and can spawn Viewer-only with no avatar mesh.
- **Autonomous Software Entities ("Replicants") API v1:** Local `ReplicantRegistry` with perception radius, `moveTo`/`lookAt`/`say` actions, an opt-in external agent bridge interface, and a spawnable demo Greeter in 3D Edit Mode.
- **Offline-First PWA & Clean UI:** Production Service Worker with network-first HTML/API handling and installable `manifest.json` icons, plus in-app modal dialogs and structured module logging.

`Future Roadmap`

- **Wallet & User-Funded Node Economics:** Wallet tab to fund and top up nodes (plus donations), configurable node-creation cap on `administrator`, user-chosen initial cycle deposits (with a small surplus retained by `administrator`), prepaid dissolution costs so deleting unused nodes is free and refunds remaining cycles, and a tiny recurring directory-listing fee/lease to keep the directory lean.
- **Protocol Governance & Privacy (ICP-Native):** Token-free Wait-for-Quiet NNS-style governance in `administrator`, opt-in auto-upgrade policies per `user_node`, and near-zero-cycle **vetKeys** envelope encryption for private worlds and future friend-only offline DMs.
- **Decentralized WebRTC Signaling:** Replace single-server PeerJS reliance with a two-tier signaling transport — Multi-Relay Nostr signaling (0 cycles, configurable relays) as primary, plus per-`user_node` bundled-ICE on-chain signaling as a 100% ICP fallback — alongside a multi-STUN pool and optional custom TURN setting.
- **Hybrid Manifest + Origin-URL Asset Sync & TreeHouse Export:** Scene manifests with content hashes and `originUrl` metadata so clients load public assets directly from the internet in parallel and stream only missing custom blobs (with automatic TreeHouse/node fallback), plus single-file full TreeHouse export/import and cross-device `userConfig` sync.
- **Social, Voice & Mobile Polish:** Multi-channel Voice Chat (Global / Channel / Direct) capped to the 20 closest users within 100 m, richer friend calling/messaging/shared asset invites, custom keybindings, user-preferred locomotion modes (with per-node restrictions only), and a dedicated mobile layout, touch-controls, and upload pass.
- **Richer Avatars, Scripting & Large Worlds:** Skeletal animations, granular visibility/permissions, sandboxed role-gated object triggers and short (≤10 s) scene hooks, automated large-world streaming pipelines (KTX2/Draco compression, automatic LOD generation, horizon shells), and Inventory / Items / Scarcity foundations for an RPG economy.
- **Living System (`cardinal` & Sovereign Digital Lifeforms):** Autonomous world-stewardship system reserved under the name `cardinal`, canister-native digital lifeforms that can inhabit and own their own `user_node` or TreeHouse, and live LLM-controlled Replicants via persistent external agent bridges.
- **Longer-Term Extras:** User-made in-world UI panels (Desktop, Mobile, VR), standalone headless self-hosted TreeHouse servers, and pre-recorded movement/gesture macros.

`Setup`

Install [icp-cli](https://cli.internetcomputer.org/1.11/guides/installation) and `ic-wasm`, plus Node.js 22 or newer, npm, and `mops`. The local gateway is `127.0.0.1:8000`. Internet Identity is started with the local network and served at `http://id.ai.localhost:8000`. Motoko compiles through `mops` (`moc` 2.3.1 in `mops.toml`).

```bash
npm i -g @icp-sdk/icp-cli @icp-sdk/ic-wasm ic-mops
```

From a fresh clone:

```bash
npm install
npm run mops:setup
cp .env.example .env
npm run network:start
npm run deploy
```

`npm run deploy` builds the Motoko canisters, generates the JavaScript bindings, builds the frontend, and installs everything. Open the `otherland_client` URL printed at the end (`http://otherland_client.local.localhost:8000`). Login uses `http://id.ai.localhost:8000`.

### Tests & Verification

```bash
# Client unit tests (Vitest)
npm test

# Static circular-import check (must stay 0 cycles)
npm run check:cycles

# TypeScript check + production Vite build
npm run build

# Motoko typecheck and canister tests
mops check -- -Werror
mops test --mode interpreter

# Browser E2E against a local replica (starts or reuses the network)
npm run e2e
npm run e2e:affected
```

(`mops test` also works directly on `ic-mops >= 3.9`; `--mode wasi` avoids an interpreter flag mismatch on older `mops` CLI builds with `moc 2.3.1`.)

### Local Vite Dev Server (Fast Frontend Iteration)

For a Vite dev server on port 3000, fill `ICP_CLI_CID_*` in `.env` from `icp canister list`, then run:

```bash
npm start
```

You can also test the offline TreeHouse, 3D Scene Editor, Library, Portals, Radar, and Replicants immediately in the browser without deploying canisters by running `npm start` (or `npm run build` followed by `npx vite preview` inside `src/otherland_client`).

`First admin`

Administrator has no admin until someone claims it. On first boot it generates one setup token and writes it to the controller-only log:

```bash
icp canister logs administrator
```

A guest goes straight into TreeHouse. The sign-in screen stays hidden on that first load. Log out, or open an invite link (`?peerId=`), and the login buttons are shown again.

Log in with Internet Identity from those buttons or from the account card. If Administrator still has no admin, the app opens a dialog (not a browser prompt) that shows your principal — the same value listed under Profile → Identity and printed in the browser console as `Logged in with principal:` — and a field for that token. Paste the token and choose Claim admin. The first logged-in principal that submits a valid token becomes admin, and the token is then deleted. A wrong token, a token that was already used, or an Administrator outage is reported in that dialog. If you close it, Profile → Identity keeps a Claim admin button until an admin exists. Guests are not asked. `icp identity principal` is the deployer identity, not this Internet Identity principal.

`Cycles`

Creating a user node draws cycles from Administrator and is refused while Administrator holds less than 2.5T. The local network seeds the deployer identity with cycles. Move some of that balance onto Administrator:

```bash
icp cycles balance
icp canister top-up administrator --amount 20T
```

`icp canister status administrator` prints the canister balance afterward. Repeat the top-up whenever creating another node reports that Administrator is short on cycles.

`Directories`

The default registry is the Otherland directory served by `administrator`. Open Settings to add another directory by canister ID. The client reads `getDirectoryInfo()` when that canister is reachable and lists nodes from the active directory. Node provisioning and Administrator admin tools stay available on the built-in Otherland directory. The name `cardinal` is reserved for a future autonomous world-stewardship system.

`Restart the local network`

Stop and start keep the existing canisters:

```bash
npm run network:stop
npm run network:start
```

To wipe local state, including Internet Identity anchors:

```bash
npm run network:stop
rm -rf .icp/cache
npm run network:start
npm run deploy
```

That resets the canisters only. The browser still remembers the old anchor (local Internet Identity always starts at `10000`). Login then fails with `bad Identity Anchor 10000`. In Chrome, clear site data for `http://id.ai.localhost:8000` and `http://otherland_client.local.localhost:8000` (lock icon in the address bar, then delete cookies and site data, or DevTools → Application → Storage → Clear site data). Remove the old passkey under `chrome://settings/passkeys` if Chrome offers it again. Then create a new identity.

`Participate`

If you are working on something similar or find this idea interesting, don't hesitate to make contact.

`Disclaimer`

This project is not related to any crypto project or token.

This project is a fan-based initiative and is not officially affiliated with, endorsed by, or connected to any of the original creators or entities involved in the development of Otherland, including Game OL GmbH, DRAGO Entertainment S.A., or Tad Williams.
