# WP-005: GPU instancing coverage for remaining repeats

- Track: Worlds
- Size: S
- Status: ready
- Depends on: none
- Owner approval required: No.

## Goal

Batch remaining static repeated meshes into `InstancedMesh` so large worlds with many copies stay cheap, without breaking editor selection.

## Why

[ADR 0001](../adr/0001-drop-10m-grid-large-world-lod.md) requires GPU instancing. `runtime/instancing.js` and `runtime/largeWorld.js` already batch some repeats. Coverage is incomplete for later large-world pipelines.

## Scope

- Find static repeats that still spawn unique meshes (same hash, same material, not edited).
- Batch those repeats through the existing instancing helper.
- Keep editor selection mapping from instance id back to khet id.
- Skip avatars, portals, and dynamic bodies.

## Non-goals

- MeshBVH (WP-003).
- LOD generation.
- Changing the 24-object small-world visibility rule.

## Acceptance criteria

- N copies of the same static khet become one instanced batch.
- Editor select/move still targets one instance.
- Unit tests: extend `runtime/instancing.test.js` and `runtime/largeWorld.test.js`.
- E2E: `@loading` and `@editor` still pass.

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

- `src/otherland_client/src/runtime/instancing.js`
- `src/otherland_client/src/runtime/largeWorld.js`
- `src/otherland_client/src/editor/sceneEditor.js` only if instance picking needs a one-line map

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/runtime/environment.js`
- `src/otherland_client/src/khet/load.js`
- `package.json`

## Candid / interface changes

None.

## Dependencies on other packages

WP-003 waits so MeshBVH sees the finished batches.

## Cycle-cost impact

None.

## Risks

- Batching a mesh the editor is transforming will desync the gizmo. Exclude the current selection.

## Size estimate

S: widen existing batch criteria and tests.
