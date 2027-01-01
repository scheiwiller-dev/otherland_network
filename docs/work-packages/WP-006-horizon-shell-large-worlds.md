# WP-006: Horizon shell coverage for large worlds

- Track: Worlds
- Size: S
- Status: blocked
- Depends on: WP-004
- Owner approval required: No.

## Goal

Show a horizon shell on large worlds when the builder left `horizonShell` unset, and keep explicit `none` as off.

## Why

[ADR 0001](../adr/0001-drop-10m-grid-large-world-lod.md) requires a horizon shell. Decorative presets `none` / `city` / `ocean` / `isles` already exist; default is `none`.

## Scope

- On a large world with unset horizon, pick a shell from the sky preset.
- Keep an explicit `none` off.
- Small rooms stay without a shell unless the builder picks one.

## Non-goals

- New shell art packs.
- Fog defaults (WP-004).
- Candid changes.

## Acceptance criteria

- Large world + default atmosphere shows a shell.
- Explicit `horizonShell: none` stays empty.
- Unit tests: extend `runtime/environment.test.js` and `runtime/atmosphere.test.js`.
- E2E: `@loading` still passes.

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

- `src/otherland_client/src/runtime/environment.js`
- `src/otherland_client/src/runtime/atmosphere.js`

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/runtime/instancing.js`
- `src/otherland_client/src/khet/**`

## Candid / interface changes

None.

## Dependencies on other packages

WP-004 edits the same atmosphere/environment files first.

## Cycle-cost impact

None.

## Risks

- A heavy shell mesh can hurt mobile GPUs. Keep the existing low-poly presets.

## Size estimate

S: defaulting rule plus tests.
