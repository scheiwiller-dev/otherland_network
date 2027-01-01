# WP-085: Mobile upload pass

- Track: Polish
- Size: S
- Status: blocked
- Depends on: WP-084, WP-074
- Owner approval required: No.

## Goal

Make Library and khet upload usable on a phone: file picker, progress, and cancel.

## Why

README future work: mobile upload pass.

## Scope

- Touch-friendly Library upload.
- Progress on `#app-topbar-center`.
- Cancel pending upload.

## Non-goals

- New converters.
- Desktop layout.

## Acceptance criteria

- A phone-width Library upload completes or cancels cleanly.
- Unit tests for upload UI helpers.
- E2E: `@editor` or `@loading` mobile upload if CI file chooser works; otherwise unit tests plus desktop upload regression.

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

- `src/otherland_client/src/ui/libraryPanel.js`
- `src/otherland_client/src/khet/upload.js`
- `src/otherland_client/src/styles/`

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/world/movement.js`

## Candid / interface changes

None.

## Dependencies on other packages

WP-084 first. WP-074 lands first so `khet/upload.js` is not edited in parallel.

## Cycle-cost impact

Same chunked uploads as today.

## Risks

- iOS file picker quirks; keep the existing input element.

## Size estimate

S: upload UI on the mobile layout.
