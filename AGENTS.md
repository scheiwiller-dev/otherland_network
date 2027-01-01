# Otherland Network agent guide

Otherland Network is an Internet Computer virtual-world app. Motoko canisters (`administrator`, `user_node`) host the directory, node factory, and per-user worlds. The browser client is Three.js, Rapier, and PeerJS, with an offline TreeHouse plus live network nodes. Guests can walk a local TreeHouse; signed-in users create nodes, join worlds, chat, and edit scenes.

## Layout

- `src/otherland_network/` — Motoko canisters and Candid: `administrator.mo`, `user_node.mo`, `common/`, `administrator/`, `user_node/`
- `src/otherland_client/` — Vite client, assets, and generated bindings
- `src/otherland_client/src/nodes/` — directory, node actors, roles, access
- `src/otherland_client/src/network/` — replica URLs, sessions, PeerJS mesh
- `src/otherland_client/src/network/peermesh/` — PeerJS handshake, codec, presence
- `src/otherland_client/src/editor/` — 3D scene editor, outliner, inspectors
- `src/otherland_client/src/portals/` — portal definitions, planes, crossing
- `src/otherland_client/src/runtime/` — world load, LOD, interactions, lights
- `src/otherland_client/src/khet/` — placed-object records, upload, cache
- `src/otherland_client/src/world/` — movement, connection, lifecycle
- `src/otherland_client/src/treehouse/` — local TreeHouse hosting and invites
- `src/otherland_client/src/social/` — chat, friends, DMs, presence
- `src/otherland_client/src/avatars/` — appearance, custom avatars, name tags
- `src/otherland_client/src/ui/` — menus, dialogs, settings, HUD chrome
- `src/otherland_client/src/vr/` — WebXR session and spatial UI
- `src/otherland_client/src/identity/` — Internet Identity and local e2e identities
- `src/otherland_client/src/e2e/` — localhost-only Playwright bridge
- `src/landing_page/` — marketing site assets
- `e2e/` — Playwright specs, fixtures, and config
- `test/` — Motoko canister tests
- `scripts/` — cycle check and E2E deploy
- `docs/` — Open Directory Standard

## Checks

```bash
mops test --mode interpreter
npm test
npm run build
npm run check:cycles
npm run e2e            # deploys or reuses a local replica
npm run e2e:headed
E2E_REUSE=1 npm run e2e
npm run e2e:deploy
```

Local replica: `npm run network:start` then `npm run deploy`. Frontend: `http://otherland_client.local.localhost:8000`. E2E sign-in uses `?e2e=1&e2eUser=alice` or `bob` on localhost only.

## Branch workflow

Feature branches open pull requests into `dev`. Only `main` and `dev` are long-lived. `main` is updated only from `dev`.

## Standing rules

- Keep cycle-costing ICP calls to a minimum. Prefer query calls. Never let one user's actions spend another user's node cycles.
- No mainnet deployment or real-money flows without explicit owner approval.
- Use latest stable dependencies (ICP tooling, Three.js, Rapier, PeerJS).
- Keep files cohesive and sensibly split. Do not split just to split. Keep 0 circular imports.
- Be careful with chunked asset upload, PeerJS sync, physics, and `KhetCache`. Avoid large reckless refactors.
- In-app dialogs only. Never use browser `alert`, `confirm`, or `prompt`.
- Greyed-out buttons keep their labels and open an unlock dialog.
- TreeHouse Settings always stays unlocked.
- Candid changes must update `.did` files and client bindings together.
- Concise, human-readable comments: a top-of-file comment per module and comments on non-obvious logic.
- Every change needs unit tests. User-facing flows need an E2E spec.
- README: leave the top 3 links and the `Participate` and `Disclaimer` sections untouched.
- Top bar center (`#app-topbar-center`) is where sync progress and errors are shown.
