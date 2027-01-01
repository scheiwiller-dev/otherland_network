# WP-071: Governance proposal submit and list

- Track: Governance and privacy
- Size: M
- Status: blocked
- Depends on: WP-070
- Owner approval required: No.

## Goal

Let the genesis neuron submit and list Wait-for-Quiet proposals. Execution stays in WP-072.

## Why

[ADR 0011](../adr/0011-icp-native-roadmap.md): token-free NNS-style Wait-for-Quiet governance.

## Scope

- Proposal record: id, action, payload, createdAt, state.
- Submit (neuron owner) and list/query.
- Cap open proposals.
- Admin UI list.

## Non-goals

- Voting and execution (WP-072).
- Token ballots.

## Acceptance criteria

- Genesis owner can submit; others cannot.
- List is a query.
- Motoko tests.
- E2E: FULL admin list.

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
- `test/administrator.test.mo`
- `src/otherland_client/src/ui/adminPanel.js`

### Must not touch

- `src/otherland_network/user_node.did`
- `src/otherland_client/src/network/**`

## Candid / interface changes

Add proposal submit/list on `administrator`. Update `.did` and bindings.

## Dependencies on other packages

WP-070 first. WP-072 waits.

## Cycle-cost impact

List is a query. Submit is one update.

## Risks

- Unbounded proposal payloads; cap size.

## Size estimate

M: proposal store, UI list.
