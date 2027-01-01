# ADR 0002: Large worlds load 100 m full resolution, LOD beyond, with hysteresis

## Status

Accepted

## Date

2026-12-28

## Context

Large open worlds cannot download and keep every GLB at full resolution. The client needs a fixed nearby radius and a stable promote/demote rule so objects at the boundary do not thrash.

## Decision

Large worlds load full resolution within 100 m and lower-resolution LOD or proxies beyond, with hysteresis promotion and demotion.

## Consequences

`runtime/worldLod.js` sets `FULL_RES_RADIUS_M = 100`, `LARGE_WORLD_SPAN_M = 100`, and `FULL_RES_HYSTERESIS_M = 8`. A world is large when its AABB span exceeds 100 m. Distant khets use `lodGltfData` when present, otherwise a proxy mesh. Promotion happens at 100 m; demotion waits until the player is beyond 108 m. The scene editor forces full resolution. `worldController.syncWithNode` drives the streamer and reports progress on `#app-topbar-center`.
