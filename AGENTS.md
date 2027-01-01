# Otherland Network agent guide

Otherland Network is an Internet Computer virtual-world app. Motoko canisters (`administrator`, `user_node`) host the directory, node factory, and per-user worlds. The browser client is Three.js, Rapier, and PeerJS, with an offline TreeHouse plus live network nodes. Guests can walk a local TreeHouse; signed-in users create nodes, join worlds, chat, and edit scenes.

Read [`ARCHITECTURE.md`](ARCHITECTURE.md) for module ownership, canister query/update surfaces, and key flows. Decision records live in [`docs/adr/`](docs/adr/README.md). Remaining work is split into agent-sized packages in [`ROADMAP.md`](ROADMAP.md) and [`docs/work-packages/`](docs/work-packages/README.md).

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
- `ARCHITECTURE.md` — module map, canister surfaces, and key flows
- `ROADMAP.md` — remaining work packages, dependency graph, and parallel-start list
- `docs/` — Open Directory Standard, architecture decision records, and work packages

## Checks

```bash
mops test --mode interpreter
npm test
npm run build
npm run check:cycles
npm run e2e            # deploys or reuses a local replica
npm run e2e:headed
npm run e2e:affected   # smoke plus tags for files changed vs origin/dev
E2E_REUSE=1 npm run e2e
E2E_REUSE=1 npm run e2e:affected
npm run e2e:deploy
```

## Selective E2E

Playwright specs carry area tags such as `@smoke`, `@join`, `@portals`, and `@editor`. `e2e/affected-map.json` maps source globs to those tags. `scripts/e2e-affected.mjs` diffs against `origin/dev` (or a CI base) and prints `@smoke`, a `--grep` pattern, or `FULL`.

PRs into `dev` run the affected selection. The full suite runs on PRs into `main`, pushes to `dev`, the nightly schedule, and `workflow_dispatch`. Docs-only changes run `@smoke`. Unmapped files under `src/` or `e2e/`, canister or Candid changes, lockfiles, Playwright fixtures/config, CI workflows, shared cache (`storage/idbCache*`), and shared core (`network/`, `worldLoader*`, `worldLod*`, `khet/`, `identity/`, app bootstrap) run `FULL`.

Local replica: `npm run network:start` then `npm run deploy`. Frontend: `http://otherland_client.local.localhost:8000`. E2E sign-in uses `?e2e=1&e2eUser=alice` or `bob` on localhost only.

## Branch workflow

Feature branches open pull requests into `dev`. Only `main` and `dev` are long-lived. `main` is updated only from `dev`.

Pick roadmap work from [`ROADMAP.md`](ROADMAP.md). Start only a `ready` package, or a `blocked` package whose dependencies are already merged. Stay inside that package's file list. Do not start a `parked` package unless the owner asks.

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
- Every new E2E spec must carry area tags. Update `e2e/affected-map.json` whenever new source folders are added or features move.
- README: leave the top 3 links and the `Participate` and `Disclaimer` sections untouched.
- Top bar center (`#app-topbar-center`) is where sync progress and errors are shown.
