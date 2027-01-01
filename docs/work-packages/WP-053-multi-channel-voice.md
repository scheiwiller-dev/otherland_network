# WP-053: Multi-channel voice: Global, Channel, Direct

- Track: Voice and locomotion
- Size: M
- Status: blocked
- Depends on: WP-050
- Owner approval required: No.

## Goal

Add Global, Channel, and Direct voice channels on top of the 20/100 m spatial cap.

## Why

README future work: multi-channel Voice Chat (Global / Channel / Direct) capped to the 20 closest users within 100 m.

## Scope

- Channel picker in the HUD.
- Global ignores distance but still caps at 20.
- Direct is one peer.
- Spatial remains the default.

## Non-goals

- Friend calling (WP-080).
- Offline voice messages.

## Acceptance criteria

- Switching channel changes who is audible.
- Spatial still drops peers beyond 100 m.
- Unit tests for channel membership.
- E2E: `@peer-sync` channel switch if two users can toggle mic in CI; otherwise unit tests plus `@peer-sync` regression.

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

- `src/otherland_client/src/runtime/spatialAudio.js`
- `src/otherland_client/src/runtime/peerSync.js`
- `src/otherland_client/src/ui/` voice HUD

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/world/movement.js`

## Candid / interface changes

None.

## Dependencies on other packages

WP-050 first. WP-080 waits so `runtime/spatialAudio.js` stays serial.

## Cycle-cost impact

None.

## Risks

- Global voice on a full node can exceed the 20 cap; keep the cap.

## Size estimate

M: channel state, HUD, tests.
