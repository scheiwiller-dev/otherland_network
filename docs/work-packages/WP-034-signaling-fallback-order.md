# WP-034: Signaling fallback order, zero administrator load

- Track: Signaling
- Size: S
- Status: blocked
- Depends on: WP-033
- Owner approval required: No.

## Goal

Codify transport order: Nostr first, `user_node` bundled ICE second, and no `administrator` signaling. Remove leftover broker dependence except local-dev override.

## Why

[ADR 0014](../adr/0014-decentralized-webrtc-signaling.md): primary Nostr, ICP fallback, zero load on `administrator`.

## Scope

- One helper chooses the transport and reports it on `#app-topbar-center` when falling back.
- Local replica may still override the broker.
- Document the order in `ARCHITECTURE.md` PeerJS flow.

## Non-goals

- New Candid.
- Friend calling (WP-080).

## Acceptance criteria

- Healthy relays never write ICE to the node.
- Relay failure uses the node inbox.
- No new `administrator` method is called during join.
- Unit tests for the chooser.
- E2E: `@join` and `@treehouse`.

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

- `src/otherland_client/src/network/`
- `ARCHITECTURE.md` PeerJS / signaling flow

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/khet/**`

## Candid / interface changes

None.

## Dependencies on other packages

Last signaling package. WP-102 parked work waits.

## Cycle-cost impact

Primary path stays 0 cycles. Fallback stays on the visited node only.

## Risks

- A flapping relay could bounce transports; stick to one choice per session.

## Size estimate

S: chooser, status, docs.
