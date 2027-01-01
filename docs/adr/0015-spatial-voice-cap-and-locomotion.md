# ADR 0015: Spatial voice cap and locomotion preference

## Status

Accepted

## Date

2026-12-27

## Context

Spatial voice should stay cheap as a node fills up. Locomotion style is a user preference; a node may only restrict specific methods such as flying.

## Decision

Cap active WebRTC voice connections to the 20 closest users within 100 m. Locomotion methods are a user preference; nodes may only restrict specific methods such as flying.

## Consequences

Spatial WebRTC voice exists (`runtime/spatialAudio.js`, `runtime/peerSync.js`) with `PositionalAudio` `maxDistance` 25. There is no cap of 20 closest users and no 100 m voice radius. `user_node.getNearbyPlayers` returns the closest N principals, capped at 20, with no 100 m cutoff; the mesh currently asks for 5 nearby players for PeerJS announce, not for voice.

VR locomotion preferences exist (`vr/locomotion.js`: snap/smooth turn, teleport toggle). Desktop movement has no fly toggle in `world/`. No node setting restricts flying or other locomotion methods. README lists the 20/100 m voice cap and user-preferred locomotion as future polish.
