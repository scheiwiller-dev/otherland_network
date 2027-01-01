# WP-004: Large-world distance fog where missing

- Track: Worlds
- Size: S
- Status: ready
- Depends on: none
- Owner approval required: No.

## Goal

Apply distance fog in large worlds when the authored atmosphere leaves fog unset, without overriding an explicit builder fog choice.

## Why

[ADR 0001](../adr/0001-drop-10m-grid-large-world-lod.md) calls for distance fog. Fog controls exist (`fogEnabled` defaults to false in `runtime/atmosphere.js`). Large worlds can still render with no fog.

## Scope

- Detect a large world (`LARGE_WORLD_SPAN_M`).
- If fog was never authored, apply a readable distance fog matched to the sky preset.
- If the builder set `fogEnabled` true or false, keep that choice.
- Keep TreeHouse and node atmospheres on the same rule.

## Non-goals

- Horizon shell defaults (WP-006).
- New atmosphere Candid fields.
- Volumetric fog.

## Acceptance criteria

- A large world with default atmosphere shows fog.
- A builder who turns fog off still sees no fog.
- A small room with default atmosphere stays unfogged.
- Unit tests: extend `runtime/atmosphere.test.js` and `runtime/environment.test.js`.
- E2E: `@loading` still passes; add an assertion if a large-world fixture exists.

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

- `src/otherland_client/src/runtime/atmosphere.js`
- `src/otherland_client/src/runtime/environment.js`
- `src/otherland_client/src/ui/environmentControls.js` only if the unset vs explicit flag needs a UI hint

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/khet/**`
- `src/otherland_client/src/runtime/instancing.js`
- `src/otherland_client/src/network/**`
- `src/otherland_client/index.html`

## Candid / interface changes

None. Use existing atmosphere fields. If a new `fogAuthored` flag is required, store it in the existing atmosphere record only when Candid already allows extra client-side normalization; do not edit `.did` files in this package.

## Dependencies on other packages

WP-006 waits because it also edits `runtime/environment.js`.

## Cycle-cost impact

None.

## Risks

- Overriding an explicit fog-off choice would fight builders. Treat missing vs false as different states.

## Size estimate

S: atmosphere normalize + apply, unit tests.
