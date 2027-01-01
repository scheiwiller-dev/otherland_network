# WP-032: Nostr WebRTC offer/answer handshake

- Track: Signaling
- Size: M
- Status: blocked
- Depends on: WP-031, WP-043
- Owner approval required: No.

## Goal

Use Nostr as the primary path to exchange WebRTC offers, answers, and ICE candidates for node mesh and TreeHouse join.

## Why

[ADR 0014](../adr/0014-decentralized-webrtc-signaling.md): replace single-server PeerJS reliance with multi-relay Nostr as primary.

## Scope

- Map current PeerJS handshake metadata onto Nostr signaling while keeping the data-channel protocol.
- Node join and TreeHouse invite both use Nostr when relays are reachable.
- Keep the existing PeerJS broker as a temporary fallback until WP-034.

## Non-goals

- On-chain bundled ICE (WP-033).
- Voice channel UI (WP-053).

## Acceptance criteria

- Two signed-in users join the same node and sync avatars with Nostr signaling enabled.
- TreeHouse invite still connects.
- Unit tests for offer/answer state.
- E2E: `@join`, `@peer-sync`, `@treehouse` pass.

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

- `src/otherland_client/src/network/peermesh/`
- `src/otherland_client/src/network/nostr/`
- `src/otherland_client/src/treehouse/treehouseJoin.js`

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/khet/**`
- `src/otherland_client/src/runtime/spatialAudio.js`

## Candid / interface changes

None.

## Dependencies on other packages

Needs WP-031. WP-043 lands first so `treehouse/` is not edited in parallel. WP-033 and WP-080 wait.

## Cycle-cost impact

0 canister cycles on the primary path.

## Risks

- Handshake races with the old broker can double-connect. Pick one transport per session.

## Size estimate

M: handshake rewrite on the existing mesh.
