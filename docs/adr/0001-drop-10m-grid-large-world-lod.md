# ADR 0001: Drop the 10 m grid; large worlds use LOD and streaming

## Status

Accepted

## Date

Dec 2026

## Context

The 2021 white paper described worlds on a 10 m grid. That layout does not match the current client, which loads authored rooms and open scenes and needs far view distances on modest hardware.

## Decision

Drop the 10 m grid. Small rooms load whole. Large open worlds use LOD plus a horizon shell, bounding-volume proximity streaming and culling, GPU instancing, compressed GLBs, and distance fog, aiming for far view distances on modest hardware.

## Consequences

The edit grid is a toggleable `THREE.GridHelper` of size 50 in `runtime/environment.js`, shown only while editing. Small worlds load every object (`runtime/worldLod.js`, `runtime/largeWorld.js`). Large-world LOD, proxy boxes, hysteresis, decorative horizon-shell presets (`none` / `city` / `ocean` / `isles`), optional fog, and `InstancedMesh` batching exist. Texture images can be compressed in the material pipeline. The client loads GLBs with Three.js `GLTFLoader` and does not run a Draco, meshopt, or KTX2 mesh pipeline. No MeshBVH library is in the tree; proximity uses khet AABBs and object bounding radii. README still lists automatic LOD generation and KTX2/Draco as later work.
