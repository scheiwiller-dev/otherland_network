# WP-084: Mobile layout and touch controls

- Track: Polish
- Size: M
- Status: blocked
- Depends on: WP-051, WP-052, WP-061
- Owner approval required: No.

## Goal

Give phones a dedicated layout and reliable touch locomotion, including the fly toggle.

## Why

README future work: dedicated mobile layout, touch-controls, and upload pass. `niplejs` is already a dependency; layout is still desktop-first.

## Scope

- Responsive menu and HUD for narrow viewports.
- Touch stick + look that does not fight editor gestures.
- Fly toggle reachable on mobile.
- Keep PWA install working.

## Non-goals

- Mobile upload pass (WP-085).
- VR layout.

## Acceptance criteria

- At 390px width the menu and HUD stay usable.
- Touch move works in TreeHouse.
- Unit tests for layout helpers.
- E2E: `@smoke` and `@hud` at a mobile viewport.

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

- `src/otherland_client/src/styles/`
- `src/otherland_client/src/ui/`
- `src/otherland_client/src/world/movement.js`
- `src/otherland_client/index.html` layout wrappers
- `src/otherland_client/src/runtime/viewerInit.js` touch setup

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/khet/upload.js`

## Candid / interface changes

None.

## Dependencies on other packages

Needs fly prefs, node locomotion restrictions, and the wallet tab so `world/movement.js` and `index.html` stay serial. WP-092 waits.

## Cycle-cost impact

None.

## Risks

- `maximum-scale=1.0` already limits zoom; do not make text unreadably small.

## Size estimate

M: layout, touch, tests.
