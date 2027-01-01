# WP-080: Friend calling

- Track: Polish
- Size: M
- Status: blocked
- Depends on: WP-032, WP-053, WP-081
- Owner approval required: No.

## Goal

Let friends start a direct call that joins voice without requiring both users to already share a node.

## Why

README future work: richer friend calling/messaging/shared asset invites.

## Scope

- Call button on the friends list.
- Incoming call uses an in-app dialog.
- Voice uses the Direct channel rules and the 20-cap.
- Decline and hang up.

## Non-goals

- Offline call history.
- Persistent offline DMs (WP-103).

## Acceptance criteria

- Alice can call Bob; Bob can accept or decline.
- Unit tests for call state.
- E2E: `@presence` or `@peer-sync` two-user call if CI can grant mic; otherwise unit tests plus friends HUD regression.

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

- `src/otherland_client/src/social/`
- `src/otherland_client/src/ui/` friends HUD
- `src/otherland_client/src/runtime/spatialAudio.js`

### Must not touch

- `src/otherland_network/**` unless a presence query is already enough
- `src/otherland_client/src/khet/**`

## Candid / interface changes

None expected. Use existing friend presence queries.

## Dependencies on other packages

Needs Nostr handshake, multi-channel voice, and richer friend messaging so `spatialAudio.js`, `social/`, and the friends HUD stay serial.

## Cycle-cost impact

Use existing presence queries. Do not add a ringing update storm.

## Risks

- Mic permission prompts; keep the existing mic toggle path.

## Size estimate

M: call state, dialogs, voice attach.
