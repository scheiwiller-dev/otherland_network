# WP-101: User-made in-world UI panels

- Track: Parked
- Size: L
- Status: parked
- Depends on: WP-084, WP-088
- Owner approval required: No.

This package is **parked**. Do not start it unless the owner asks.

## Goal

Let builders place user-made UI panels for Desktop, Mobile, and VR.

## Why

README longer-term extras and owner lower priority: user-made UI elements.

## Scope

- Split this L item before any implementation.
- Desktop, mobile, and VR panel hosts.
- Role-gated edit.

## Non-goals

- Starting this work now.
- Replacing the existing spatial menu.

## Acceptance criteria

- A later unpark PR must split this into S/M packages with tests and E2E tags `@hud` / `@editor`.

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

- future `ui/`, `vr/`, `editor/` panel modules

### Must not touch

- Do not start while parked.

## Candid / interface changes

Unknown until unparked.

## Dependencies on other packages

Parked. Depends on mobile layout and scene hooks.

## Cycle-cost impact

Unknown.

## Risks

- L size; must split before coding.

## Size estimate

L, parked. Split before work.
