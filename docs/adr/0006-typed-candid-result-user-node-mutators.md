# ADR 0006: Typed Candid Result returns on user_node mutators

## Status

Accepted

## Date

2026-12-28

## Context

`assert` traps abort the call and hide a typed reason from the client. Join, upload, and scene writes need errors the UI can show without treating every failure as a replica fault.

## Decision

`user_node` mutators return typed Candid `Result` values instead of `assert` traps.

## Consequences

`joinSession` returns `Result<Principal, NodeError>`. Many mutators return `Result<(), NodeError>` or `Result<(), Text>`, including upload abort, reader sync, blob writes, chat, scene setters, worldState, portals, and lifecycle. The client unwraps these in `utils/nodeResult.js`.

Not every mutator matches the decision yet. `init` still uses `assert` and is canister-only. Several methods still return `()` and fail silently: `grantReadAccess`, `revokeReadAccess`, `grantWriteAccess`, `revokeWriteAccess`, `setModerator`, `setGuest`, `deleteKhet`, `updatePosition`, `sendSignalingMessage`, `leaveSession`, `acceptCycles`. `finalizeKhetUpload` and `finalizeBlob` return `opt text` error strings rather than `Result`.
