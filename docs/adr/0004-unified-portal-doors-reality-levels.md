# ADR 0004: Unified portal doors and non-Euclidean reality levels

## Status

Accepted

## Date

Dec 2026

## Context

Node-to-node travel and in-world non-Euclidean crossings need one portal mechanism so rendering, range gating, and persistence stay aligned.

## Decision

Portal doors only open and become see-through at close range and close/turn opaque when far. The same mechanism supports seamless invisible barriers between reality levels.

## Consequences

Portal records share one shape in `portals/definition.js` with mode `door` or `barrier`. Default open range is 8 m and close range is 10 m. `PortalPlane` drives opacity from open amount. `runtime/portalMath.js` applies open/close hysteresis. Crossing is in `portals/crossing.js`. User nodes store at most 32 portals (`user_node/scene.mo`).
