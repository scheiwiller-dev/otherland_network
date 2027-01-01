# WP-012: Client own-node cycle queries

- Track: Cycles
- Size: S
- Status: blocked
- Depends on: WP-010, WP-011
- Owner approval required: No.

## Goal

Paint owned-node cycle balances with the cheapest allowed read, cached, and never by asking another user's node.

## Why

[ADR 0005](../adr/0005-minimize-cycle-costing-canister-calls.md) gap: `getOwnNodeCycles` is an update because it calls the node. After WP-010/WP-011 the client can prefer queries and TTL caches.

## Scope

- Update `nodes/ownedNodes.js` and `nodes/cycleGuards.js` to use the new reads.
- Cache balances for the existing TTL.
- Keep directory rows at `cycles = null` for nodes the caller does not own.

## Non-goals

- Wallet funding.
- Changing listing page size.

## Acceptance criteria

- Owned rows still show a balance.
- Foreign rows still hide cycles.
- Unit tests: `nodes/ownedNodes.test.js`, `nodes/cycleGuards.test.js`.
- E2E: `@directory` still passes.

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

- `src/otherland_client/src/nodes/ownedNodes.js`
- `src/otherland_client/src/nodes/cycleGuards.js`
- `src/otherland_client/src/nodes/nodeManager.js` cycle paint path

### Must not touch

- `src/otherland_network/**` (already changed by WP-010/011)
- `src/otherland_client/src/ui/adminPanel.js`
- `src/otherland_client/src/khet/**`

## Candid / interface changes

None in this package.

## Dependencies on other packages

Needs both cycle Candid packages. WP-073 waits.

## Cycle-cost impact

Must reduce or cache update calls. Never query another user's node cycles.

## Risks

- Stale cache after top-up; invalidate on Node Settings refresh.

## Size estimate

S: client guards and tests.
