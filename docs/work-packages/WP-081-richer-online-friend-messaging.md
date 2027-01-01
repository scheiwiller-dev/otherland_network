# WP-081: Richer online friend messaging

- Track: Polish
- Size: M
- Status: blocked
- Depends on: WP-061
- Owner approval required: No.

## Goal

Improve live friend DMs while both users are online: unread counts, better thread UI, and invite-to-world from a thread.

## Why

README future work: richer friend messaging. Live DMs already exist over PeerJS. Persistent offline DMs are parked.

## Scope

- Unread badge on Profile / friends.
- Thread view that stays usable on desktop.
- Invite-to-current-world action from a thread.
- Keep messages live-only.

## Non-goals

- Offline persistence (WP-103).
- vetKeys.
- Friend calling (WP-080).

## Acceptance criteria

- A DM increments unread until the thread is opened.
- Invite action starts the existing invite flow.
- Unit tests: `social/directMessages.test.js` and friends HUD tests.
- E2E: `@smoke` chat still passes; add `@presence` if a two-user DM spec is added.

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

- `src/otherland_client/src/social/directMessages.js`
- `src/otherland_client/src/social/`
- `src/otherland_client/src/ui/` friends/profile HUD
- `src/otherland_client/index.html` profile/friends markup

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/khet/**`
- `src/otherland_client/src/network/nostr/**`
- offline message store

## Candid / interface changes

None.

## Dependencies on other packages

WP-061 owns the first `index.html` edit. WP-080 and parked WP-103 wait.

## Cycle-cost impact

No new canister writes for live DMs.

## Risks

- Do not persist DM bodies in this package.

## Size estimate

M: unread, thread UI, invite action.
