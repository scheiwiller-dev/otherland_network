# WP-001: Draco and KTX2 GLB decode pipeline

- Track: Worlds
- Size: M
- Status: ready
- Depends on: none
- Owner approval required: No.

## Goal

Load Draco-compressed meshes and KTX2/Basis textures through the existing Three.js GLTF path so compressed public and Library GLBs render in TreeHouse and user nodes.

## Why

[ADR 0001](../adr/0001-drop-10m-grid-large-world-lod.md) records that the client still loads GLBs with `GLTFLoader` and has no Draco, meshopt, or KTX2 pipeline. README lists KTX2/Draco as later large-world work.

## Scope

- Add Three.js `DRACOLoader` and `KTX2Loader` (and meshopt decode if a GLB needs it) behind one loader helper used by khet and Library preview.
- Keep uncompressed GLB load working.
- Ship decoder wasm/js from the client bundle or a same-origin path; do not fetch decoders from a third-party CDN at runtime.
- Unit-test loader selection and failure fallback to a visible error on `#app-topbar-center`.

## Non-goals

- Automatic LOD generation (WP-002).
- Recompressing existing stored blobs.
- Changing `KhetMetadata` Candid.
- MeshBVH (WP-003).

## Acceptance criteria

- A Draco GLB and a KTX2-textured GLB load in TreeHouse and on a user node.
- An uncompressed GLB still loads.
- Unit tests: new `khet/gltfPipeline.test.js` (or equivalent) covers compressed vs uncompressed selection and decoder failure.
- Existing `khet/load.test.js` and `runtime/worldLod.test.js` still pass.
- E2E: extend or add a spec tagged `@loading` that places a compressed sample if a fixture GLB is in-repo; otherwise a unit fixture plus `@loading` smoke of TreeHouse place is enough if the compressed fixture cannot be committed.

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

- `src/otherland_client/src/khet/load.js`
- new `src/otherland_client/src/khet/gltfPipeline.js` (or `runtime/gltfPipeline.js`)
- `src/otherland_client/src/library/preview.js` if preview uses a separate loader
- `src/otherland_client/package.json` and root `package-lock.json` if decoder assets need a copy step
- `src/otherland_client/vite.config.js` only to copy decoder files
- decoder static assets under `src/otherland_client/`

### Must not touch

- `src/otherland_network/**` and `*.did`
- `src/otherland_client/src/network/**`
- `src/otherland_client/src/runtime/environment.js`
- `src/otherland_client/src/runtime/instancing.js`
- `src/otherland_client/src/ui/wallet*` and wallet tab markup

## Candid / interface changes

None.

## Dependencies on other packages

None. WP-002, WP-003, and WP-086 wait for this package because they share the loader or `package.json`.

## Cycle-cost impact

None. Decode is client-side.

## Risks

- Decoder wasm size can regress first load; keep files cached and lazy-init loaders.
- `package.json` changes force FULL E2E.
- KTX2 needs a working WebGL2 / WebGPU path on the test browser.

## Size estimate

M: one loader helper, two call sites, decoder assets, unit tests.
