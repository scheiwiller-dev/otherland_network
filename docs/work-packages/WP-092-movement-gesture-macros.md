# WP-092: Pre-recorded movement and gesture macros

- Track: Polish
- Size: M
- Status: blocked
- Depends on: WP-084, WP-086
- Owner approval required: No.

## Goal

Record a short movement/gesture macro and play it back on the local avatar.

## Why

README longer-term extras: pre-recorded movement/gesture macros.

## Scope

- Record pose samples for a few seconds.
- Play, stop, and delete a macro.
- Playback respects node locomotion restrictions.

## Non-goals

- Sharing macros on-chain.
- VR-only authoring.

## Acceptance criteria

- A recorded walk path replays.
- Stop cancels playback.
- Unit tests for record/play.
- E2E: `@hud` if a record button is reachable.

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

- `src/otherland_client/src/world/movement.js`
- `src/otherland_client/src/avatars/`
- macro HUD under `ui/`

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/khet/**`

## Candid / interface changes

None.

## Dependencies on other packages

Needs mobile movement work and skeletal playback so `world/movement.js` stays serial.

## Cycle-cost impact

None.

## Risks

- Playback that ignores collision will desync physics; drive the same movement path as live input.

## Size estimate

M: recorder, player, HUD.
