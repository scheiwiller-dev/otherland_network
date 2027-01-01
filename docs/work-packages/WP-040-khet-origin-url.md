# WP-040: originUrl on khet metadata

- Track: Assets
- Size: M
- Status: blocked
- Depends on: WP-022
- Owner approval required: No.

## Goal

Store optional `originUrl` on khet metadata so a later loader can fetch public bytes from the original internet URL.

## Why

[ADR 0013](../adr/0013-hybrid-asset-transfer-origin-url.md): `KhetMetadata` has `hash` and `gltfDataRef` and no `originUrl`.

## Scope

- Add optional `originUrl` to Motoko types, Candid, and client records.
- Library URL placements copy the source URL onto the khet.
- Validate URL scheme (https only, length cap).
- Do not fetch the URL yet (WP-042).

## Non-goals

- Scene manifest (WP-041).
- Hybrid fetch (WP-042).

## Acceptance criteria

- A URL-placed khet round-trips `originUrl`.
- Invalid URLs are rejected.
- Motoko tests and `khet/record.test.js` cover the field.
- E2E: FULL; place-from-Library still works.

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

- `src/otherland_network/common/types.mo`
- `src/otherland_network/user_node.mo`
- `src/otherland_network/user_node.did`
- `src/otherland_network/user_node/assets.mo`
- `test/user_node.test.mo`
- `src/otherland_client/src/khet/record.js`
- `src/otherland_client/src/library/placement.js`

### Must not touch

- `src/otherland_network/administrator.did`
- `src/otherland_client/src/network/**`

## Candid / interface changes

Add `originUrl : opt text` to `KhetMetadata`. Update `.did` and bindings together.

## Dependencies on other packages

Needs typed finalize (WP-022). WP-041 waits.

## Cycle-cost impact

Metadata write stays on the existing upload/update path.

## Risks

- Upgrade must keep old khets readable with `originUrl = null`.

## Size estimate

M: Candid field, validators, placement copy.
