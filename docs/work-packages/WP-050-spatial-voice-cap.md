# WP-050: Spatial voice cap: 20 closest within 100 m

- Track: Voice and locomotion
- Size: M
- Status: ready
- Depends on: none
- Owner approval required: No.

## Goal

Keep active WebRTC voice connections to the 20 closest users within 100 m.

## Why

[ADR 0015](../adr/0015-spatial-voice-cap-and-locomotion.md): spatial voice exists with `maxDistance` 25 and no 20/100 m cap. `getNearbyPlayers` has no distance cutoff.

## Scope

- Select the 20 closest remote players within 100 m.
- Open voice only for that set; close others.
- Keep the mic toggle.
- Do this client-side from known poses; do not add a new update call.

## Non-goals

- Multi-channel voice (WP-053).
- Raising `PositionalAudio` maxDistance unless needed for the 100 m rule.

## Acceptance criteria

- A 21st distant or farther-than-100 m peer has no voice connection.
- Walking closer swaps the set.
- Unit tests: extend `runtime/spatialAudio.test.js` with a selector helper.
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

- `src/otherland_client/src/runtime/spatialAudio.js`
- `src/otherland_client/src/runtime/peerSync.js`

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/network/nostr/**`
- `src/otherland_client/src/world/movement.js`

## Candid / interface changes

None. Optional later query change is out of scope.

## Dependencies on other packages

WP-053 and WP-080 wait.

## Cycle-cost impact

None if selection uses poses already synced. Do not poll `getNearbyPlayers` on a timer for voice.

## Risks

- Flapping at the 100 m edge; add a small hysteresis.

## Size estimate

M: selector, connect/disconnect, tests.
