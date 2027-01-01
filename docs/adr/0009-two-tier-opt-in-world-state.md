# ADR 0009: Two-tier opt-in persistent worldState

## Status

Accepted

## Date

2026-12-28

## Context

Live worlds need doors, lamps, and custom variables to survive reload when the author opts in, without writing every ephemeral interaction to the canister. The local TreeHouse needs the same persistence without a node.

## Decision

Persistent `worldState` is two-tier and opt-in, and is also persisted locally for the TreeHouse.

## Consequences

Interaction points carry `persistState`. `types.persistStateEnabled` treats a missing flag as false. `interactions/worldStateRuntime.js` keeps ephemeral changes on PeerJS, writes TreeHouse host state to `localStorage` immediately, and batches user-node writes every 1800 ms to `setWorldStateBatch`. The canister stores up to 256 entries, accepts batches of 32, and rate-limits each caller. Reset World State calls `resetWorldState` on a user node. The canister write path does not re-check the interaction `persistState` flag; the client decides whether to persist.
