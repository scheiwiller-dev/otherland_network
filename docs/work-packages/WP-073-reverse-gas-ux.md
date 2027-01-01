# WP-073: Zero-crypto reverse-gas UX

- Track: Governance and privacy
- Size: M
- Status: blocked
- Depends on: WP-012, WP-061
- Owner approval required: No.

## Goal

Hide crypto jargon. Users see human costs; visiting a node never spends that node's cycles because of another user's browse or chat.

## Why

[ADR 0011](../adr/0011-icp-native-roadmap.md): zero-crypto reverse-gas UX. Standing cycle rules already forbid one user spending another user's node cycles.

## Scope

- Wallet and Node Settings copy talks about compute balance, not token tickers.
- Visitor actions stay on queries or PeerJS.
- Owner sees when their node is paying for storage/upgrades.

## Non-goals

- Changing cycle accounting math.
- Mainnet.

## Acceptance criteria

- Directory browse still does not call foreign `getCyclesBalance`.
- Copy review: no required token ticker on Wallet for local replica.
- Unit tests for copy helpers and `nodes/ownedNodes.test.js`.
- E2E: `@directory` and `@smoke`.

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

- wallet and node settings UI
- `src/otherland_client/src/nodes/ownedNodes.js`
- `src/otherland_client/src/ui/lockedFeature.js`

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/khet/**`

## Candid / interface changes

None.

## Dependencies on other packages

Needs cycle client guards and the wallet tab.

## Cycle-cost impact

Must not add update calls on visitor paths.

## Risks

- Over-hiding balances can block owners from seeing a dying node. Owners still see their own balance.

## Size estimate

M: copy, guards, tests.
