# WP-070: Wait-for-Quiet genesis neuron bootstrap

- Track: Governance and privacy
- Size: M
- Status: blocked
- Depends on: WP-063
- Owner approval required: No.

## Goal

Replace the long-term admin story with a token-free genesis neuron the solo developer controls, without removing the current claim-admin path until governance can execute.

## Why

[ADR 0011](../adr/0011-icp-native-roadmap.md): Wait-for-Quiet governance with a solo-dev genesis neuron bootstrap. Today admin claim is a one-time setup token.

## Scope

- Store a genesis neuron owned by the current admin principal.
- Query neuron state.
- Keep `claimAdmin` for first boot.
- Admin UI shows the genesis neuron.

## Non-goals

- Proposals (WP-071).
- Token voting.
- NNS integration.

## Acceptance criteria

- After claim, genesis neuron exists and is queryable.
- A non-admin cannot rewrite it.
- Motoko tests.
- E2E: FULL; admin claim still works.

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
- `src/otherland_network/administrator/admin.mo`
- `test/administrator.test.mo`
- `src/otherland_client/src/ui/adminPanel.js`

### Must not touch

- `src/otherland_network/user_node.did`
- `src/otherland_client/src/khet/**`

## Candid / interface changes

Add neuron query/bootstrap methods on `administrator`. Update `.did` and bindings.

## Dependencies on other packages

WP-063 first so `administrator.did` is not edited in parallel with economics. WP-071 waits.

## Cycle-cost impact

Neuron reads are queries. Bootstrap is one update.

## Risks

- Do not brick existing admin claim on already-deployed local replicas.

## Size estimate

M: neuron record, claim hook, admin UI.
