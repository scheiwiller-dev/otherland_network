# WP-082: Shared asset invites

- Track: Polish
- Size: M
- Status: blocked
- Depends on: WP-043, WP-081
- Owner approval required: No.

## Goal

Let a user send a friend a Library or TreeHouse asset invite that the friend can import.

## Why

README future work: shared asset invites.

## Scope

- Invite payload with hash and optional bytes or origin URL.
- Friend accepts in an in-app dialog and the asset lands in Library.
- Reuse TreeHouse export hashing rules.

## Non-goals

- Public asset marketplace.
- On-chain asset store for invites.

## Acceptance criteria

- Accepting an invite adds a Library entry.
- Hash mismatch is rejected.
- Unit tests for invite payload.
- E2E: `@treehouse` or `@editor` invite path.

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
- `src/otherland_client/src/library/`
- `src/otherland_client/src/treehouse/` invite helpers

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/khet/upload.js` unless placement is requested

## Candid / interface changes

None.

## Dependencies on other packages

WP-043 first. WP-081 lands first so `social/` is not edited in parallel.

## Cycle-cost impact

Live invite over PeerJS. No canister blob write until the friend places the object.

## Risks

- Huge payloads; prefer hash + origin URL and fall back to chunked PeerJS transfer.

## Size estimate

M: invite payload, Library import, tests.
