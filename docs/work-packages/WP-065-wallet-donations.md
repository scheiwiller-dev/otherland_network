# WP-065: Wallet donations

- Track: Economics
- Size: S
- Status: blocked
- Depends on: WP-061
- Owner approval required: Yes before any real-money or mainnet donation.

## Goal

Add a donations panel on the Wallet tab for the local replica, with copy that real donations stay owner-gated.

## Why

README wallet future work includes donations.

## Scope

- Donation form and history stub on Wallet.
- Local replica can record a fake/dev donation without moving real ICP.
- Guest unlock dialog stays.

## Non-goals

- Node deposits.
- Mainnet treasury.

## Acceptance criteria

- Signed-in user can open the donations panel.
- No mainnet transfer occurs.
- Unit tests for the panel.
- E2E: `@smoke` wallet open if the tab is unlocked.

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

- wallet UI under `src/otherland_client/src/ui/`
- `src/otherland_client/index.html` wallet tab

### Must not touch

- `src/otherland_network/**` unless a later owner-approved ledger is requested
- `src/otherland_client/src/khet/**`

## Candid / interface changes

None in the first slice.

## Dependencies on other packages

WP-061 first.

## Cycle-cost impact

None.

## Risks

- Do not collect payment credentials.

## Size estimate

S: panel and tests.
