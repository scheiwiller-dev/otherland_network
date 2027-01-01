# WP-020: Typed Result on ACL and role mutators

- Track: Candid results
- Size: M
- Status: blocked
- Depends on: WP-010, WP-011
- Owner approval required: No.

## Goal

Make ACL and role mutators return typed `Result` values instead of silent `()`.

## Why

[ADR 0006](../adr/0006-typed-candid-result-user-node-mutators.md): `grantReadAccess`, `revokeReadAccess`, `grantWriteAccess`, `revokeWriteAccess`, `setModerator`, and `setGuest` still return `()` and fail silently.

## Scope

- Change those six methods to `Result<(), NodeError>` or `Result<(), Text>`.
- Unwrap on the client and show failures in existing in-app dialogs or `#app-topbar-center`.
- Keep administrator sync callers working.

## Non-goals

- Session/signaling mutators (WP-021).
- `init` (WP-022).

## Acceptance criteria

- Unauthorized grant returns a typed error, not a silent no-op.
- Owner grant still succeeds.
- Motoko tests cover each method.
- Client unit tests unwrap the new results.
- E2E: FULL; `@node-settings` still passes.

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

- `src/otherland_network/user_node.mo`
- `src/otherland_network/user_node.did`
- `src/otherland_network/user_node/moderation.mo`
- `src/otherland_network/administrator/` sync callers
- `test/user_node.test.mo`
- `src/otherland_client/src/utils/nodeResult.js`
- client ACL callers under `nodes/` and `ui/nodeSettings.js`

### Must not touch

- `src/otherland_network/administrator.did` unless a sync stub must change
- `src/otherland_client/src/khet/**`
- `src/otherland_client/src/network/**`

## Candid / interface changes

Change the six mutator signatures on `user_node`. Update `.did` and bindings together.

## Dependencies on other packages

WP-010 and WP-011 must finish first so `user_node` and `administrator` Candid are not edited together. WP-021 waits.

## Cycle-cost impact

Same update methods; no extra calls.

## Risks

- Administrator allow-list sync calls these methods; update those call sites in the same PR.

## Size estimate

M: six methods, client unwrap, tests.
