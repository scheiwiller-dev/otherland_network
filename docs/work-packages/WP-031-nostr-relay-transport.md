# WP-031: Configurable multi-relay Nostr transport

- Track: Signaling
- Size: M
- Status: blocked
- Depends on: WP-030, WP-003
- Owner approval required: No.

## Goal

Add a multi-relay Nostr client with configurable relay URLs, used later as the primary 0-cycle signaling transport.

## Why

[ADR 0014](../adr/0014-decentralized-webrtc-signaling.md): multi-relay Nostr is the intended primary path and is not in the client.

## Scope

- Connect to several relays; publish and subscribe to ephemeral signaling events.
- Settings list for relay URLs with a sane default set.
- No `administrator` calls.
- Unit-test relay fan-out and reconnect with a fake WebSocket.

## Non-goals

- Full offer/answer handshake (WP-032).
- Removing PeerJS broker yet.

## Acceptance criteria

- Two local clients can publish and receive a signed ephemeral event through a test relay or mock.
- A down relay does not crash join.
- Unit tests for the Nostr helper.
- E2E: `@join` still passes with the existing broker until WP-032.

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

- new `src/otherland_client/src/network/nostr/`
- `src/otherland_client/src/ui/` relay settings
- `src/otherland_client/package.json` if a Nostr library is added
- `e2e/affected-map.json` for the new folder

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/khet/**`
- `src/otherland_client/src/network/peermesh/handshake.js` (WP-032)

## Candid / interface changes

None.

## Dependencies on other packages

WP-030 owns ICE settings. WP-003 is the previous `package.json` editor if a library is added. WP-032 waits.

## Cycle-cost impact

0 canister cycles.

## Risks

- Public relays are untrusted; treat payloads as untrusted input.
- `package.json` forces FULL E2E.

## Size estimate

M: transport module, settings, tests.
