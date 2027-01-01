# WP-090: Scarcity counters for inventory items

- Track: Polish
- Size: M
- Status: blocked
- Depends on: WP-089
- Owner approval required: No.

## Goal

Add max-supply counters so an item cannot be minted past its cap.

## Why

README future work: Inventory / Items / Scarcity foundations.

## Scope

- Per-item supply and max.
- Mint fails at the cap.
- HUD shows remaining supply.

## Non-goals

- Marketplace.
- Cross-node items.

## Acceptance criteria

- Mint at cap returns a typed limit error.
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
- `test/user_node.test.mo`
- inventory UI

### Must not touch

- `src/otherland_network/administrator.did`
- `src/otherland_client/src/khet/upload.js`

## Candid / interface changes

Extend item records with supply fields. Update `.did` and bindings.

## Dependencies on other packages

Last inventory package.

## Cycle-cost impact

Same mint update; no extra polls.

## Risks

- Race on two mints; canister must serialize supply.

## Size estimate

M: cap check, HUD, tests.
