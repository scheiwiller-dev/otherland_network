# WP-011: Query-only administrator node cycle status

- Track: Cycles
- Size: S
- Status: blocked
- Depends on: WP-010
- Owner approval required: No.

## Goal

Stop using an update call to read node cycle status. Admin and the owning user get cycle figures through a query, or through the existing own-node path, without a new cross-user update.

## Why

[ADR 0005](../adr/0005-minimize-cycle-costing-canister-calls.md) gap: `getNodeStatus` is an update call that returns cycles for the admin or for that user looking up their own node.

## Scope

- Add a query that returns node id, public flag, and cycles for admin or the owning user.
- Keep `getNodeStatus` as a thin wrapper or retire client use of the update.
- Admin panel reads the query.

## Non-goals

- Wallet top-up (WP-061+).
- Changing `topUpNodeCycles`.

## Acceptance criteria

- Admin panel shows cycles without a new update on every refresh.
- A stranger cannot read another user's node cycles.
- Motoko tests in `test/administrator.test.mo`.
- E2E: FULL; `@smoke` admin/directory paths still pass.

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

- `src/otherland_network/administrator.mo`
- `src/otherland_network/administrator.did`
- `src/otherland_network/administrator/`
- `test/administrator.test.mo`
- `src/otherland_client/src/ui/adminPanel.js`
- `ARCHITECTURE.md`

### Must not touch

- `src/otherland_network/user_node.mo` and `user_node.did`
- `src/otherland_client/src/khet/**`
- `src/otherland_client/src/network/**`

## Candid / interface changes

Add or change administrator query methods. Update `administrator.did` and bindings together.

## Dependencies on other packages

WP-010 lands first so only one Motoko package edits canister files at a time. WP-012 and WP-020 wait.

## Cycle-cost impact

Moves a cycle read off an update. Query must not trigger `user_node` updates. If the IC still requires an update to read another canister's cycles, document that and keep the update admin-or-owner only, with client caching.

## Risks

- IC management cycle reads may still need an update. If so, keep the update and add client TTL guards instead of inventing a fake query.

## Size estimate

S: one read path, admin panel, tests.
