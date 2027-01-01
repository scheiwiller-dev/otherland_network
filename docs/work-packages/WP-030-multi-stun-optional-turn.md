# WP-030: Multi-STUN pool and optional TURN setting

- Track: Signaling
- Size: M
- Status: blocked
- Depends on: WP-061
- Owner approval required: No.

## Goal

Give PeerJS / WebRTC a configurable multi-STUN pool and an optional custom TURN setting, without putting signaling load on `administrator`.

## Why

[ADR 0014](../adr/0014-decentralized-webrtc-signaling.md): multi-STUN pool and optional TURN are not in the client. PeerJS uses `0.peerjs.com` unless a local override is set.

## Scope

- Default to a small public STUN pool.
- Settings UI for extra STUN URLs and optional TURN URL + credential.
- Pass ICE servers into existing PeerJS / RTCPeerConnection options.
- Keep local replica overrides working.

## Non-goals

- Nostr transport (WP-031).
- Bundled ICE (WP-033).
- Running a TURN server.

## Acceptance criteria

- A join still connects with the default STUN pool.
- A custom TURN value is stored locally and applied to the next Peer connection.
- Unit tests: ICE config helper plus `network/localDevOverrides.test.js` and `network/peermesh.test.js`.
- E2E: `@join` and `@peer-sync` still pass.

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

- `src/otherland_client/src/network/localDevOverrides.js`
- `src/otherland_client/src/network/network.js`
- new ICE helper under `network/`
- `src/otherland_client/src/ui/` settings surface for STUN/TURN
- `src/otherland_client/index.html` only for the settings fields

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/khet/**`
- `src/otherland_client/src/runtime/spatialAudio.js`
- wallet tab markup

## Candid / interface changes

None. Zero `administrator` load.

## Dependencies on other packages

WP-061 owns the first `index.html` settings/wallet edit. WP-031 waits because it shares `network/`.

## Cycle-cost impact

None on canisters.

## Risks

- TURN credentials in localStorage are secrets; never log them.
- A bad TURN URL must not block TreeHouse guest join.

## Size estimate

M: ICE helper, settings, Peer options, tests.
