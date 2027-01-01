# WP-078: Lifeform-owned node or TreeHouse

- Track: Lifeforms
- Size: M
- Status: blocked
- Depends on: WP-077, WP-043
- Owner approval required: No.

## Goal

Allow a registered lifeform to own a `user_node` or a TreeHouse export identity, without human Internet Identity.

## Why

[ADR 0011](../adr/0011-icp-native-roadmap.md): lifeforms can own their own node or TreeHouse.

## Scope

- Provision a node whose owner is a lifeform principal.
- Lifeform TreeHouse export can be imported as that lifeform's local world.
- Human admin cannot silently take ownership.

## Non-goals

- Autonomous balancing (WP-104).
- Wallet UX for lifeforms beyond local replica.

## Acceptance criteria

- A lifeform-owned node appears in the registry with that owner.
- Human `requestCanister` still creates a human-owned node.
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
- `src/otherland_network/user_node.mo`
- `src/otherland_network/user_node.did`
- `test/`
- `src/otherland_client/src/nodes/`
- `src/otherland_client/src/treehouse/` import owner field

### Must not touch

- `cardinal` actor
- parked orchestration

## Candid / interface changes

Extend provision/registry for lifeform owners. Update both `.did` files and bindings.

## Dependencies on other packages

Needs lifeform principals and TreeHouse export. Parked WP-104 waits.

## Cycle-cost impact

Provision cost follows the economics packages in force at the time.

## Risks

- Ownership transfer bugs can lock a world. Keep a governance recovery proposal type.

## Size estimate

M: owner principal path, tests.
