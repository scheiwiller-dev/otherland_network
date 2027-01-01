# WP-051: User locomotion preferences including fly toggle

- Track: Voice and locomotion
- Size: M
- Status: blocked
- Depends on: WP-083
- Owner approval required: No.

## Goal

Make locomotion a user preference on desktop, touch, and VR, including a fly toggle. Auto-climb stays the grounded default.

## Why

[ADR 0015](../adr/0015-spatial-voice-cap-and-locomotion.md): VR prefs exist; desktop has no fly toggle. [ADR 0016](../adr/0016-avatar-auto-climb.md) stays in force for walk mode.

## Scope

- Persist walk / fly (and existing VR snap/smooth/teleport) as user prefs.
- Desktop and touch honor fly when enabled.
- Viewer-only fly camera stays available.
- Settings UI in the existing settings / VR menu.

## Non-goals

- Node restrictions (WP-052).
- Custom keybindings (WP-083).

## Acceptance criteria

- Fly toggle lifts the avatar; walk restores gravity and auto-step.
- Pref survives reload.
- Unit tests: new locomotion pref tests plus `vr/locomotion.test.js` and `world/physics.test.js`.
- E2E: `@hud` or `@join` covers the toggle.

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
- `src/otherland_client/src/vr/locomotion.js`
- `src/otherland_client/src/vr/spatialMenu.js`
- new desktop locomotion prefs helper
- settings markup if needed

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/runtime/spatialAudio.js`
- wallet tab

## Candid / interface changes

None.

## Dependencies on other packages

WP-083 lands the key-bind map first so `world/movement.js` is not edited twice. WP-051 also installs a locomotion-restriction hook that defaults to allow-all. WP-052, WP-084, and WP-092 wait.

## Cycle-cost impact

None.

## Risks

- Fly through portals and floors; keep collider checks or document noclip as fly-only.

## Size estimate

M: prefs, movement branch, UI, tests.
