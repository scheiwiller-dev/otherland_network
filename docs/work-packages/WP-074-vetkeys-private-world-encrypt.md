# WP-074: vetKeys envelope encryption for private-world blobs

- Track: Governance and privacy
- Size: M
- Status: blocked
- Depends on: WP-052, WP-072, WP-002
- Owner approval required: No.

## Goal

Encrypt private-world asset blobs with vetKeys-derived envelope keys so the canister stores ciphertext.

## Why

[ADR 0011](../adr/0011-icp-native-roadmap.md): vetKeys envelope encryption for private worlds. Offline DMs stay parked (WP-103).

## Scope

- Derive a world envelope key for a private node.
- Encrypt blobs before `storeBlobChunk`.
- Public nodes stay plaintext.
- Local replica / mock vetKeys if mainnet vetKeys is unavailable.

## Non-goals

- Decrypt-on-join UX (WP-075).
- Offline DMs (WP-103).

## Acceptance criteria

- A private-node upload stores ciphertext.
- A public-node upload stays plaintext.
- Unit tests for envelope encrypt; Motoko tests that the node stores bytes without reading plaintext.
- E2E: FULL.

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

- `src/otherland_client/src/khet/upload.js`
- new crypto helper under `identity/` or `khet/`
- `src/otherland_network/user_node.mo` only if a key-id field is required
- `src/otherland_network/user_node.did` if Candid changes
- `test/user_node.test.mo`

### Must not touch

- `src/otherland_network/administrator.did` unless vetKeys setup lives there
- offline DM storage

## Candid / interface changes

Add optional envelope key id on private blobs if needed. Update `.did` and bindings together.

## Dependencies on other packages

Needs WP-052 so `user_node.did` is free, WP-072 for governance, and WP-002 so `khet/upload.js` is free. WP-075 waits.

## Cycle-cost impact

Encrypt on the client. Avoid extra canister updates beyond today's chunk writes.

## Risks

- Losing the envelope key bricks private assets. Document recovery.
- Mock crypto must not ship as production security.

## Size estimate

M: encrypt path, key id, tests.
