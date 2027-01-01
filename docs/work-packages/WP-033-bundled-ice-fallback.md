# WP-033: Per-user_node bundled-ICE signaling fallback

- Track: Signaling
- Size: M
- Status: blocked
- Depends on: WP-032, WP-041
- Owner approval required: No.

## Goal

When Nostr relays fail, exchange bundled ICE through the current `user_node` signaling inbox so a node can still mesh with 100% ICP fallback.

## Why

[ADR 0014](../adr/0014-decentralized-webrtc-signaling.md): per-`user_node` bundled-ICE on-chain signaling is the ICP fallback. Today's inbox carries PeerJS ids, not bundled ICE.

## Scope

- Define a compact bundled-ICE payload (SDP + candidates) with size caps.
- Send it with `sendSignalingMessage` and read it with `getSignalingMessages`.
- Keep `administrator` off the path.
- Rate-limit with existing signaling guards.

## Non-goals

- Nostr transport.
- TURN hosting.

## Acceptance criteria

- With relays forced down, two users on a node still connect.
- Oversized payloads are rejected.
- Motoko tests for payload caps; client tests for bundle encode/decode.
- E2E: `@join` and `@peer-sync` with a relay-down flag if the bridge can set it.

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

- `src/otherland_network/user_node.mo`
- `src/otherland_network/user_node.did` only if the signaling text cap or a new method is required
- `src/otherland_network/common/presence.mo`
- `test/user_node.test.mo`
- `src/otherland_client/src/network/peermesh/`
- `src/otherland_client/src/nodes/cycleGuards.js`

### Must not touch

- `src/otherland_network/administrator.mo`
- `src/otherland_client/src/khet/**`

## Candid / interface changes

Prefer the existing text inbox. If a new method or cap is required, update `user_node.did` and bindings together.

## Dependencies on other packages

Needs Nostr handshake and the `user_node` Candid chain through WP-041. WP-034 waits.

## Cycle-cost impact

Fallback uses update `sendSignalingMessage`. Keep announce rate at the existing guard. Queries read the inbox.

## Risks

- SDP blobs can blow the inbox. Cap size and drop stale bundles.
- Never write signaling to `administrator`.

## Size estimate

M: payload, caps, fallback dial, tests.
