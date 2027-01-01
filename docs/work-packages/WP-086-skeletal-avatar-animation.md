# WP-086: Richer skeletal avatar animation playback

- Track: Polish
- Size: M
- Status: blocked
- Depends on: WP-001
- Owner approval required: No.

## Goal

Play idle/walk/run clips on custom and standard avatars, including compressed GLBs.

## Why

README future work: skeletal animations. `khet/load.js` already starts an `AnimationMixer` when clip names are listed; avatar locomotion does not drive a full clip set.

## Scope

- Pick idle/walk clips from avatar GLBs.
- Cross-fade on move start/stop.
- Remote peers play the same clip from pose speed.

## Non-goals

- Authoring new avatar meshes.
- Gesture macros (WP-092).

## Acceptance criteria

- A walking avatar plays a walk clip when the GLB has one.
- Missing clips fall back to the current mesh pose.
- Unit tests for clip selection.
- E2E: `@peer-sync` still passes.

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

- `src/otherland_client/src/avatars/`
- `src/otherland_client/src/khet/load.js` mixer hook

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/world/movement.js` except reading speed

## Candid / interface changes

None.

## Dependencies on other packages

WP-001 first so compressed avatar GLBs decode. WP-042 and WP-092 wait so `khet/load.js` stays serial.

## Cycle-cost impact

None.

## Risks

- Mixer leaks when avatars despawn; dispose on leave.

## Size estimate

M: clip select, local/remote playback, tests.
