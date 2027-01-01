# WP-061: Wallet tab on the local replica

- Track: Economics
- Size: M
- Status: ready
- Depends on: none
- Owner approval required: Yes for any mainnet wallet, real ICP, or payment provider. Local replica UI may proceed.

## Goal

Unlock the Wallet tab for signed-in users on the local replica: show balances and prepare top-up chrome without real money.

## Why

[ADR 0012](../adr/0012-user-funded-node-economics.md): wallet tab and payment flow come before user-funded nodes. The Wallet button is still `future-update`.

## Scope

- Enable `#wallet-btn` after sign-in on local/dev.
- Show Administrator-independent ICP/cycle placeholders the local replica can support.
- Keep greyed-out labels and unlock dialogs for guests.
- No payment provider and no mainnet.

## Non-goals

- Cycle deposit on create (WP-062).
- Donations (WP-065).
- Mainnet wallet connect.

## Acceptance criteria

- Signed-in local user can open Wallet.
- Guest still gets the unlock dialog.
- Unit tests: `ui/lockedFeature.test.js` updated; new wallet panel tests.
- E2E: `@smoke` signed-in home; add `@directory` or a wallet tag if a spec is added.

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

- `src/otherland_client/index.html` wallet tab
- `src/otherland_client/src/ui/lockedFeature.js`
- new wallet panel under `ui/`
- `src/otherland_client/src/styles/`

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/khet/**`
- `src/otherland_client/src/network/**`
- README Participate and Disclaimer

## Candid / interface changes

None.

## Dependencies on other packages

WP-061 owns the first `index.html` edit. WP-030, WP-043, WP-062, WP-065, WP-073, WP-081, WP-083, WP-084, and WP-091 wait.

## Cycle-cost impact

Reads must stay queries or cached own-node reads.

## Risks

- Do not wire a real payment flow. Mark any later mainnet step as owner-blocked.

## Size estimate

M: unlock tab, panel, tests.
