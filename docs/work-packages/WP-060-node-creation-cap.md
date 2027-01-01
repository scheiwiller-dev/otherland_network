# WP-060: Configurable node-creation cap on administrator

- Track: Economics
- Size: S
- Status: blocked
- Depends on: WP-052
- Owner approval required: No.

## Goal

Add an admin-configurable cap N on how many nodes `administrator` will create, replacing the implicit one-node-per-principal rule only as far as the cap allows.

## Why

[ADR 0012](../adr/0012-user-funded-node-economics.md): add a configurable node-creation cap on `administrator` first. Today `requestCanister` returns the existing node; there is no cap N.

## Scope

- Admin query/update for the cap. Default keeps today's one-node behavior unless the owner sets otherwise.
- `requestCanister` refuses create when the caller is at the cap.
- Admin UI field.
- Keep `MIN_PROVISION_BALANCE` checks.

## Non-goals

- User-funded deposits (WP-062).
- Wallet tab (WP-061).

## Acceptance criteria

- Default behavior still returns the existing node.
- A cap of 0 blocks new creates.
- Motoko tests for cap allow/deny.
- E2E: FULL; create-node path still works at the default cap.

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
- `src/otherland_network/administrator/lifecycle.mo`
- `test/administrator.test.mo`
- `src/otherland_client/src/ui/adminPanel.js`
- `src/otherland_client/src/nodes/nodeManager.js`

### Must not touch

- `src/otherland_network/user_node.did`
- `src/otherland_client/src/khet/**`

## Candid / interface changes

Add cap getter/setter on `administrator`. Update `.did` and bindings together.

## Dependencies on other packages

Waits for the earlier Motoko/`user_node` chain through WP-052 so canister files stay serial. WP-062 waits.

## Cycle-cost impact

Create still spends Administrator cycles until WP-062. Cap checks are local to `administrator`.

## Risks

- Raising the cap above 1 needs a registry change; if multi-node is too large, keep N=1 as the default and still ship the configurable field.

## Size estimate

S: cap field, guard, admin UI, tests.
