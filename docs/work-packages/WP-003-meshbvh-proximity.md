# WP-003: MeshBVH proximity streaming and picking

- Track: Worlds
- Size: M
- Status: blocked
- Depends on: WP-001, WP-005
- Owner approval required: No.

## Goal

Use a bounding-volume hierarchy for large-world proximity, raycast picking, and visibility so streaming does not rely only on khet AABBs.

## Why

[ADR 0001](../adr/0001-drop-10m-grid-large-world-lod.md): no MeshBVH library is in the tree; proximity uses khet AABBs and object bounding radii.

## Scope

- Add `three-mesh-bvh` (latest stable compatible with the current Three.js).
- Build a BVH for static world meshes after load and after editor transforms settle.
- Use the BVH for editor picking and for large-world proximity / visibility queries.
- Keep the current AABB path as fallback when a BVH is missing.

## Non-goals

- Changing LOD radii.
- Replacing Rapier colliders.
- Instancing batch rules (WP-005).

## Acceptance criteria

- Editor click-select still hits the intended mesh in a large world.
- Proximity streaming still promotes at 100 m.
- Unit tests: BVH helper tests plus existing `editor/sceneEditor.test.js`, `runtime/largeWorld.test.js`, `interactions/proximity.test.js`.
- E2E: `@editor` and `@loading` still pass.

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

- `src/otherland_client/package.json` and lockfile
- `src/otherland_client/src/runtime/largeWorld.js`
- `src/otherland_client/src/editor/sceneEditor.js` picking path
- `src/otherland_client/src/interactions/proximity.js`
- new BVH helper under `runtime/`

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/khet/load.js` (owned by WP-001 / WP-002)
- `src/otherland_client/src/network/**`

## Candid / interface changes

None.

## Dependencies on other packages

WP-001 owns the first `package.json` change. WP-005 finishes instancing so the BVH sees batched meshes. WP-088 waits for this package.

## Cycle-cost impact

None.

## Risks

- BVH rebuilds during cobuild can hitch; rebuild after idle, not every pointer move.
- InstancedMesh picking must still resolve instance ids.

## Size estimate

M: dependency, helper, two or three call sites, tests.
