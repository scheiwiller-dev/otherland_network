# WP-089: Item and inventory records

- Track: Polish
- Size: M
- Status: blocked
- Depends on: WP-087
- Owner approval required: No.

## Goal

Add item records and a per-user inventory on the visited node, without scarcity rules yet.

## Why

README future work: Inventory / Items / Scarcity foundations for an RPG economy.

## Scope

- Item definition and inventory query/update on `user_node`.
- Simple inventory HUD.
- Owner can mint a test item on the local replica.

## Non-goals

- Scarcity counters (WP-090).
- Trading.
- Real-money items.

## Acceptance criteria

- Owner mint appears in the owner's inventory.
- A visitor cannot mint.
- Motoko tests.
- E2E: FULL.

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
- `src/otherland_network/common/types.mo`
- `test/user_node.test.mo`
- new inventory UI under `ui/`

### Must not touch

- `src/otherland_network/administrator.did`
- wallet payment flow

## Candid / interface changes

Add item/inventory methods on `user_node`. Update `.did` and bindings.

## Dependencies on other packages

WP-087 first. WP-090 waits.

## Cycle-cost impact

Inventory read is a query. Mint is an owner update.

## Risks

- Do not store items on `administrator`.

## Size estimate

M: records, HUD, tests.
