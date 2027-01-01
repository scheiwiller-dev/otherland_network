# WP-105: Additional Library management functions

- Track: Parked
- Size: M
- Status: parked
- Depends on: none
- Owner approval required: No.

This package is **parked**. Do not start it unless the owner asks.

## Goal

Add the extra Library management functions the owner wants later, beyond folders, tags, search, backup, and conversion.

## Why

Owner lower priority: more Library management functions later. [ADR 0017](../adr/0017-library-single-source-for-placed-objects.md) already makes Library the single source for placed objects.

## Scope

- Wait for an owner list of functions.
- Keep Library as the single placement source.

## Non-goals

- Starting this work now.
- A second upload path beside Library.

## Acceptance criteria

- A later unpark PR lists the exact functions, unit tests, and `@editor` E2E.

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

- `src/otherland_client/src/library/`
- `src/otherland_client/src/ui/library*`

### Must not touch

- Do not start while parked.
- `KhetCache` as a second catalogue

## Candid / interface changes

None expected.

## Dependencies on other packages

Parked until the owner lists the functions.

## Cycle-cost impact

None.

## Risks

- Scope creep into khet upload.

## Size estimate

M, parked.
