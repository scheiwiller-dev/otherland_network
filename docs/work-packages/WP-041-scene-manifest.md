# WP-041: Scene manifest with content hashes

- Track: Assets
- Size: M
- Status: blocked
- Depends on: WP-040, WP-002
- Owner approval required: No.

## Goal

Expose a scene manifest of khet ids, hashes, sizes, and `originUrl` so clients can plan parallel fetches.

## Why

[ADR 0013](../adr/0013-hybrid-asset-transfer-origin-url.md): hybrid transfer needs a manifest plus `originUrl`.

## Scope

- Add a query that returns the manifest for readers.
- TreeHouse host builds the same manifest shape for PeerJS handshake.
- Client caches the manifest with the catalogue load.

## Non-goals

- Fetching `originUrl` (WP-042).
- Changing chunk size.

## Acceptance criteria

- Manifest hashes match `getAllKhets` hashes.
- Private nodes still hide the manifest from unauthorized callers.
- Motoko tests and a client manifest helper test.
- E2E: FULL; `@loading` still passes.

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
- `src/otherland_client/src/khet/controller.js`
- `src/otherland_client/src/network/peermesh/handshake.js`
- new manifest helper under `khet/`

### Must not touch

- `src/otherland_network/administrator.did`
- `src/otherland_client/src/runtime/spatialAudio.js`

## Candid / interface changes

Add a `user_node` query for the scene manifest. Update `.did` and bindings together.

## Dependencies on other packages

WP-040 first. WP-002 lands first so `khet/controller.js` is not edited in parallel. WP-042 and WP-033 wait.

## Cycle-cost impact

Manifest read is a query.

## Risks

- Handshake payload size; send hashes, not bytes.

## Size estimate

M: query, TreeHouse mirror, client helper.
