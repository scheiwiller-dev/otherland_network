# WP-083: Custom keybindings

- Track: Polish
- Size: S
- Status: ready
- Depends on: none
- Owner approval required: No.

## Goal

Let users rebind desktop movement and HUD keys, persisted locally.

## Why

README future work: custom keybindings. `input/keys.js` stores raw pressed keys; movement assumes WASD-style defaults.

## Scope

- Settings UI to rebind move, jump, fly, interact, and menu keys.
- Persist locally.
- Ignore rebinds while typing.
- Reset to defaults.

## Non-goals

- VR action remaps (Quest-first maps stay).
- `userConfig` sync (WP-044 can pick this up later).

## Acceptance criteria

- Rebound forward key moves the avatar.
- Reset restores defaults.
- Unit tests: extend `input/keys.test.js`.
- E2E: `@hud` settings rebind if practical; otherwise unit tests plus `@hud` regression.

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

- `src/otherland_client/src/input/keys.js`
- `src/otherland_client/src/input/liveControls.js`
- `src/otherland_client/src/world/movement.js` only to read the bind map
- settings UI for binds

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/vr/inputActions.js`
- `src/otherland_client/src/khet/**`

## Candid / interface changes

None.

## Dependencies on other packages

WP-051 also edits `world/movement.js`. If both are in flight, WP-083 should land first or only read a bind map WP-051 can consume. Prefer landing WP-083 before WP-051 if both start together; otherwise WP-051 must not hard-code keys.

## Cycle-cost impact

None.

## Risks

- Collision with browser shortcuts; keep Escape reserved.

## Size estimate

S: bind map, settings, tests.
