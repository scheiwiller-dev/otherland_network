# WP-021: Typed Result on session, position, signaling, deleteKhet

- Track: Candid results
- Size: M
- Status: blocked
- Depends on: WP-020
- Owner approval required: No.

## Goal

Give session, pose, signaling, cycle-accept, and `deleteKhet` mutators typed errors.

## Why

[ADR 0006](../adr/0006-typed-candid-result-user-node-mutators.md): `deleteKhet`, `updatePosition`, `sendSignalingMessage`, `leaveSession`, and `acceptCycles` still return `()`.

## Scope

- Return typed `Result` from those five methods.
- Keep `removeKhet` as the builder delete path; `deleteKhet` must stop failing silently.
- Client pose and signaling guards treat errors as skippable, not replica faults.

## Non-goals

- `init` and finalize (WP-022).
- Bundled ICE payloads (WP-033).

## Acceptance criteria

- Unauthorized `deleteKhet` returns a typed error.
- Out-of-session `updatePosition` returns a typed error.
- Motoko tests cover each method.
- Existing `nodes/cycleGuards.test.js` and join E2E still pass.
- E2E: FULL; `@join` and `@peer-sync` still pass.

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
- `src/otherland_network/user_node/session.mo`
- `test/user_node.test.mo`
- `src/otherland_client/src/network/`
- `src/otherland_client/src/nodes/cycleGuards.js`
- `src/otherland_client/src/khet/` delete callers if they use `deleteKhet`

### Must not touch

- `src/otherland_network/administrator.did`
- `src/otherland_client/src/runtime/spatialAudio.js`

## Candid / interface changes

Change the five mutator signatures. Update `.did` and bindings together.

## Dependencies on other packages

WP-020 first. WP-022 waits. WP-033 later reuses typed `sendSignalingMessage`.

## Cycle-cost impact

Same update rate. Client must keep skipping redundant pose/signaling calls.

## Risks

- High-frequency `updatePosition` must not start showing a dialog on every dropped packet.

## Size estimate

M: five methods plus hot-path client handling.
