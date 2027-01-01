# WP-022: Typed Result on init and upload finalize

- Track: Candid results
- Size: S
- Status: blocked
- Depends on: WP-021
- Owner approval required: No.

## Goal

Replace `init` asserts and `opt text` finalize errors with typed `Result` values.

## Why

[ADR 0006](../adr/0006-typed-candid-result-user-node-mutators.md): `init` still uses `assert`. `finalizeKhetUpload` and `finalizeBlob` return `opt text`.

## Scope

- `init` returns `Result<(), NodeError>` and still allows only a canister caller, once.
- `finalizeKhetUpload` and `finalizeBlob` return `Result`.
- Administrator provision and client upload unwrap the new types.

## Non-goals

- New upload protocol.
- `originUrl` (WP-040).

## Acceptance criteria

- Second `init` returns a typed conflict, not a trap.
- Failed finalize returns a typed error the top bar can show.
- Motoko tests cover init and both finalize methods.
- E2E: FULL; node create and upload paths still pass.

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
- `src/otherland_network/administrator/lifecycle.mo`
- `test/user_node.test.mo`
- `src/otherland_client/src/khet/upload.js`
- `src/otherland_client/src/utils/nodeResult.js`

### Must not touch

- `src/otherland_client/src/network/peermesh/**`
- `src/otherland_client/src/social/**`

## Candid / interface changes

Change `init`, `finalizeKhetUpload`, and `finalizeBlob`. Update `.did` and bindings together.

## Dependencies on other packages

Last ADR 0006 package. WP-040, WP-044, and WP-062 wait on the `user_node` chain.

## Cycle-cost impact

Same calls. Provision still one `init`.

## Risks

- Deploy scripts and `requestCanister` both call `init`; update both.

## Size estimate

S: three signatures and callers.
