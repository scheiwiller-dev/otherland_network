# WP-002: Automatic LOD GLB generation on upload

- Track: Worlds
- Size: M
- Status: blocked
- Depends on: WP-001, WP-022
- Owner approval required: No.

## Goal

When a builder places or uploads a GLB that has no `lodGltfData`, generate a lighter LOD GLB in the browser and store it on the same khet path the LOD streamer already reads.

## Why

[ADR 0001](../adr/0001-drop-10m-grid-large-world-lod.md) and [ADR 0002](../adr/0002-large-world-100m-lod-hysteresis.md): distant khets already use `lodGltfData` when present, otherwise a proxy box. README lists automatic LOD generation as later work.

## Scope

- Generate a simplified LOD GLB client-side after a successful Library resolve or khet upload.
- Persist LOD bytes beside the full asset on TreeHouse (`KhetCache`) and on user nodes through the existing chunked upload path.
- Skip generation when a LOD blob already exists or the mesh is already tiny.
- Show progress on `#app-topbar-center`.

## Non-goals

- Changing the 100 m / 8 m hysteresis.
- Server-side LOD generation on the canister.
- Hybrid `originUrl` fetch (WP-042).

## Acceptance criteria

- A newly placed large GLB gains `lodGltfData` and the LOD streamer uses it beyond 100 m.
- Existing khets without LOD still fall back to the proxy box.
- Unit tests: new LOD-generation helper tests; `khet/controller.lod.test.js` still passes.
- E2E: `@loading` coverage that a large-world distant object is not stuck on a missing-LOD error.

Shared checks for every package:

- `mops test --mode interpreter` when Motoko or Candid changes
- `npm test`
- `npm run build`
- `npm run check:cycles`
- User-facing flows: matching E2E spec with area tags; update `e2e/affected-map.json` if new source folders appear
- In-app dialogs only; never `alert` / `confirm` / `prompt`
- No mainnet deploy and no real-money flow without explicit owner approval

## Files and folders

### Will touch

- `src/otherland_client/src/khet/upload.js`
- `src/otherland_client/src/khet/placeLocal.js`
- `src/otherland_client/src/khet/controller.js`
- new LOD simplify helper under `khet/`
- `src/otherland_client/src/runtime/worldLod.js` only if the streamer needs a generated-LOD flag

### Must not touch

- `src/otherland_network/**` unless a later Candid field is proven necessary; prefer existing `lodGltfData` / blob refs
- `src/otherland_client/src/network/**`
- `docs/work-packages/**` except marking this package done in `ROADMAP.md`

## Candid / interface changes

None expected. Reuse existing LOD blob fields. If a new metadata field is required, stop and sequence a Candid package instead of editing `user_node.did` here.

## Dependencies on other packages

WP-001 must land first so generated LODs decode through the same pipeline. WP-022 lands first so `khet/upload.js` is not edited in parallel. WP-041 and WP-042 wait.

## Cycle-cost impact

LOD upload uses the same chunked `storeBlobChunk` updates as a full asset. Generate once per hash; do not regenerate on every join.

## Risks

- Simplification can break colliders; keep Rapier on the full mesh within 100 m.
- Large meshes can stall the main thread; yield or use a worker if generation exceeds a short budget.

## Size estimate

M: generator helper, upload/place hooks, cache keys, tests.
