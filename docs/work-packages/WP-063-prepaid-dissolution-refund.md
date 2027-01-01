# WP-063: Prepaid dissolution and remaining-cycle refund

- Track: Economics
- Size: M
- Status: blocked
- Depends on: WP-062, WP-052
- Owner approval required: Yes before mainnet or real-money refunds.

## Goal

Prepaid dissolution at create so deleting an unused node is free and refunds remaining cycles.

## Why

[ADR 0012](../adr/0012-user-funded-node-economics.md): dissolution costs are prepaid at creation so dissolving is free and refunds remaining cycles.

## Scope

- Hold a dissolution reserve at create.
- Owner dissolve stops the node, refunds remaining cycles minus the prepaid cost, and drops the registry row.
- In-app confirm dialog.

## Non-goals

- Listing fee.
- Lifeform owners (WP-078).

## Acceptance criteria

- Dissolve returns leftover cycles to the owner on the local replica.
- A non-owner cannot dissolve.
- Motoko tests for refund math.
- E2E: FULL; Node Settings dissolve path.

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
- `src/otherland_network/user_node.mo`
- `src/otherland_network/user_node.did`
- `test/administrator.test.mo`
- `test/user_node.test.mo`
- `src/otherland_client/src/ui/nodeSettings.js`

### Must not touch

- `src/otherland_client/src/khet/upload.js`
- mainnet

## Candid / interface changes

Add dissolve/refund methods. Update both `.did` files and bindings.

## Dependencies on other packages

WP-062 first. Also waits for WP-052 so `user_node.did` is free. WP-070 waits.

## Cycle-cost impact

Prepaid reserve pays dissolve. Refund must not drain `administrator` below the reserve.

## Risks

- Upgrade/stable layout: store the reserve in a new stable field with a keep-memory upgrade.

## Size estimate

M: reserve, dissolve, refund, UI.
