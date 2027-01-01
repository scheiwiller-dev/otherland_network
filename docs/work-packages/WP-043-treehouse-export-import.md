# WP-043: Single-file TreeHouse export and import

- Track: Assets
- Size: M
- Status: blocked
- Depends on: WP-061
- Owner approval required: No.

## Goal

Export a full local TreeHouse as one file and import it later, including scene records and GLB bytes.

## Why

README future work: single-file full TreeHouse export/import. Library already has a portable backup; TreeHouse does not.

## Scope

- Export scene records from `storage/treehouseStore.js` plus referenced `KhetCache` bytes.
- Import replaces or merges after an in-app confirm dialog.
- Keep TreeHouse Settings unlocked.
- Hash-check imported blobs.

## Non-goals

- `userConfig` sync (WP-044).
- Standalone TreeHouse server (WP-102).

## Acceptance criteria

- Export then import on a clean profile restores placed objects and environment.
- A corrupt file is rejected in an in-app dialog.
- Unit tests for the bundle format.
- E2E: `@treehouse` export/import path.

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

- `src/otherland_client/src/treehouse/`
- `src/otherland_client/src/storage/treehouseStore.js`
- `src/otherland_client/src/ui/treehouseSettings.js`
- `src/otherland_client/index.html` TreeHouse Settings controls
- new export helper under `treehouse/`

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/library/backup.js` except as a format reference
- `src/otherland_client/src/network/**`

## Candid / interface changes

None.

## Dependencies on other packages

WP-061 owns the first `index.html` edit. WP-032, WP-052, WP-078, and WP-082 wait. WP-102 is parked.

## Cycle-cost impact

None.

## Risks

- Large GLBs can exceed download limits; stream via Blob and show progress.
- Import must not write Library catalogue rows into `KhetCache` as catalogue entries.

## Size estimate

M: bundle format, settings buttons, tests.
