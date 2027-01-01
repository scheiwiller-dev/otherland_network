# WP-062: Initial cycle deposit with administrator surplus

- Track: Economics
- Size: M
- Status: blocked
- Depends on: WP-060, WP-061
- Owner approval required: Yes before mainnet or any real ICP transfer. Local replica cycle accounting may proceed.

## Goal

Let a user fund a new node with an initial cycle deposit rounded so `administrator` keeps a slight surplus.

## Why

[ADR 0012](../adr/0012-user-funded-node-economics.md): once a wallet exists, users fund their own `user_node` with an initial deposit and a slight `administrator` surplus.

## Scope

- Create-node flow asks for a deposit amount on the local replica.
- `administrator` keeps a documented surplus and forwards the rest to the new node.
- Refuse create when the user deposit is missing or too small.
- Keep prepaid dissolution accounting ready for WP-063.

## Non-goals

- Dissolution refund (WP-063).
- Listing fee (WP-064).
- Mainnet mint/transfer.

## Acceptance criteria

- Local create moves cycles from the user path onto the node and leaves the surplus on `administrator`.
- Underfunded create fails with a typed error.
- Motoko tests for surplus math.
- E2E: FULL create-node path on the local replica.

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
- `src/otherland_client/src/nodes/nodeManager.js`
- wallet / create dialogs

### Must not touch

- `src/otherland_client/src/khet/**`
- mainnet deploy scripts

## Candid / interface changes

Change `requestCanister` or add a deposit method on `administrator`. Do not edit `user_node.did` in this package. Update `administrator.did` and bindings together.

## Dependencies on other packages

Needs the node-creation cap and the wallet tab. WP-063 waits.

## Cycle-cost impact

User-funded create must stop spending only Administrator cycles. Never spend another user's node cycles.

## Risks

- Real ICP is owner-gated. Keep the first implementation on local replica cycles.

## Size estimate

M: deposit math, create flow, tests.
