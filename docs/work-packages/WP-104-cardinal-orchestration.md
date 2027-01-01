# WP-104: cardinal world balancing and lifeform orchestration

- Track: Parked
- Size: L
- Status: parked
- Depends on: WP-078
- Owner approval required: No.

This package is **parked**. Do not start it unless the owner asks.

## Goal

Build the reserved `cardinal` system for autonomous world balancing, maintenance, and lifeform orchestration.

## Why

[ADR 0010](../adr/0010-rename-cardinal-to-administrator.md) reserves `cardinal`. The owner marked this lower priority.

## Scope

- Split before implementation.
- New canister, not a rename of `administrator`.

## Non-goals

- Starting this work now.
- Reusing `administrator` as `cardinal`.

## Acceptance criteria

- A later unpark PR must split this into S/M packages.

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

- future `cardinal` actor; lifeform registry

### Must not touch

- Do not start while parked.
- `administrator` rename

## Candid / interface changes

New `cardinal` interface at unpark.

## Dependencies on other packages

Parked. Needs lifeform-owned worlds.

## Cycle-cost impact

Must not spend user node cycles for global balancing without owner rules.

## Risks

- L size; name collision with the old directory canister.

## Size estimate

L, parked. Split before work.
