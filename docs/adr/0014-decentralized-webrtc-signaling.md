# ADR 0014: Decentralized WebRTC signaling

## Status

Accepted

## Date

2026-12-27

## Context

PeerJS today depends on a public broker. The intended design is multi-relay Nostr as primary, per-`user_node` bundled-ICE on-chain fallback, a multi-STUN pool, optional TURN, and zero signaling load on `administrator`.

## Decision

Decentralized WebRTC signaling: multi-relay Nostr as primary, per-`user_node` bundled-ICE on-chain fallback, a multi-STUN pool and optional TURN, zero load on `administrator`.

## Consequences

Nostr, bundled ICE, a STUN pool, and TURN settings are not in the client or canisters. README lists this as future work.

What exists today: PeerJS connects to `0.peerjs.com` unless a local override is set (`network/localDevOverrides.js`). On a user node, clients announce PeerJS ids through `sendSignalingMessage` / `getSignalingMessages`. That inbox carries peer-id JSON, not bundled ICE. `administrator` is not on the signaling path. TreeHouse guests dial the host PeerJS id directly.
