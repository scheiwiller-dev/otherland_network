# WP-044: Cross-device userConfig sync

- Track: Assets
- Size: M
- Status: blocked
- Depends on: WP-033
- Owner approval required: No.

## Goal

Sync a small `userConfig` blob (settings, keybindings later, locomotion prefs) across devices through the caller's own node.

## Why

README future work: cross-device `userConfig` sync, listed with hybrid asset transfer.

## Scope

- Store a size-capped `userConfig` on the caller's `user_node`.
- Load it after sign-in; merge with local settings.
- Guests stay local-only.
- Writes are owner-only updates; reads are queries.

## Non-goals

- Inventory.
- Offline DMs.
- Syncing Library GLB bytes.

## Acceptance criteria

- A setting changed on one browser appears after sign-in on another profile of the same e2e user if the replica is shared; unit tests cover merge.
- A visitor cannot write another user's config.
- Motoko tests for cap and ACL.
- E2E: FULL; `@smoke` sign-in still passes.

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
- `src/otherland_network/user_node.did`
- `test/user_node.test.mo`
- new client helper under `identity/` or `storage/`
- `src/otherland_client/src/identity/user.js` load hook

### Must not touch

- `src/otherland_network/administrator.did`
- `src/otherland_client/src/khet/**`

## Candid / interface changes

Add owner `userConfig` query/update on `user_node`. Update `.did` and bindings together.

## Dependencies on other packages

Needs WP-033 so `user_node.did` is not edited in parallel. WP-052 waits.

## Cycle-cost impact

One query on login. Writes only when settings change, debounced.

## Risks

- Do not store wallet secrets or TURN passwords in `userConfig`.

## Size estimate

M: Candid pair, merge helper, login hook.
