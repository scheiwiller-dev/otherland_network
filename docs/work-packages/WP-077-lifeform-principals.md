# WP-077: Sovereign digital lifeform principals

- Track: Lifeforms
- Size: M
- Status: blocked
- Depends on: WP-076
- Owner approval required: No.

## Goal

Represent canister-native digital lifeforms as principals that governance can register, distinct from human Internet Identity users.

## Why

[ADR 0011](../adr/0011-icp-native-roadmap.md): canister-native sovereign digital lifeforms. Orchestration stays parked under `cardinal` (WP-104).

## Scope

- Lifeform registry on `administrator`: id, controller, label.
- Query list.
- Admin/governance register path.
- Client label helper.

## Non-goals

- Owning a node (WP-078).
- `cardinal` orchestration (WP-104).
- LLM control (WP-091).

## Acceptance criteria

- A registered lifeform principal resolves to a label.
- A random principal is not treated as a lifeform.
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

- `src/otherland_network/administrator.mo`
- `src/otherland_network/administrator.did`
- `test/administrator.test.mo`
- `src/otherland_client/src/identity/principalLabel.js`

### Must not touch

- `src/otherland_client/src/entities/` Replicant runtime
- `cardinal` canister creation

## Candid / interface changes

Add lifeform registry methods on `administrator`. Update `.did` and bindings.

## Dependencies on other packages

Needs WP-076 so administrator/Motoko files stay serial. WP-078 waits.

## Cycle-cost impact

List is a query. Register is one update.

## Risks

- Do not reuse the reserved `cardinal` name for this registry.

## Size estimate

M: registry, labels, tests.
