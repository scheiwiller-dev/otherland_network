# WP-010: Restrict user_node cycle-balance reads

- Track: Cycles
- Size: S
- Status: ready
- Depends on: none
- Owner approval required: No.

## Goal

Stop `user_node.getCyclesBalance` from answering every caller. Only the node owner, the node itself, or `administrator` may read the balance.

## Why

[ADR 0005](../adr/0005-minimize-cycle-costing-canister-calls.md) gap: `user_node.getCyclesBalance` is a query any caller can invoke.

## Scope

- Gate the query on owner / administrator.
- Return a typed empty or unauthorized result the client can ignore.
- Update Motoko tests and any client caller.

## Non-goals

- Changing `getOwnNodeCycles` (WP-012).
- `administrator.getNodeStatus` (WP-011).

## Acceptance criteria

- Anonymous and visitor principals cannot read another node's cycles.
- Owner still reads the balance.
- Motoko tests in `test/user_node.test.mo` cover allow and deny.
- E2E: FULL suite because Candid/canister files change; `@directory` and `@node-settings` still pass.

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
- `src/otherland_network/user_node/`
- `test/user_node.test.mo`
- client callers of `getCyclesBalance` if any
- `ARCHITECTURE.md` query list

### Must not touch

- `src/otherland_network/administrator.mo` and `administrator.did`
- `src/otherland_client/src/network/**`
- `src/otherland_client/src/khet/**`

## Candid / interface changes

Change `getCyclesBalance` result and/or access. Update `user_node.did` and generated bindings together.

## Dependencies on other packages

First `user_node` Candid package. WP-020 waits.

## Cycle-cost impact

Query stays 0 cycles. The fix is access, not a new update call.

## Risks

- A client that painted foreign node cycles would break; directory listing already leaves `cycles` null.

## Size estimate

S: one query gate, tests, docs.
