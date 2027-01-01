# WP-042: Hybrid originUrl fetch with TreeHouse/node fallback

- Track: Assets
- Size: M
- Status: blocked
- Depends on: WP-041, WP-002, WP-086
- Owner approval required: No.

## Goal

Fetch public assets from `originUrl` in parallel, hash-check them, and fall back to TreeHouse PeerJS or node chunks when the fetch fails.

## Why

[ADR 0013](../adr/0013-hybrid-asset-transfer-origin-url.md): clients should load public assets from the internet and stream only missing custom blobs, with TreeHouse/node fallback.

## Scope

- On catalogue load, try `KhetCache`, then `originUrl`, then node chunks or TreeHouse transfer.
- Reject a download whose hash does not match.
- Show progress on `#app-topbar-center`.
- Respect CSP / mixed-content; failed origin fetch is a fallback, not a hard error.

## Non-goals

- Changing Library online sources.
- vetKeys decrypt (WP-075).

## Acceptance criteria

- A khet with a reachable `originUrl` loads without node chunk reads.
- A bad hash or dead URL falls back and still loads.
- Unit tests for the fetch order.
- E2E: `@loading` and `@treehouse`.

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

- `src/otherland_client/src/khet/load.js`
- `src/otherland_client/src/khet/controller.js`
- `src/otherland_client/src/storage/idbCache.js` only for hash keys
- `src/otherland_client/src/library/sources/csp.test.js` if CSP must allow origins

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/network/nostr/**`

## Candid / interface changes

None.

## Dependencies on other packages

Needs manifest, LOD generation, and skeletal load-hook work so `khet/load.js` and `khet/controller.js` are not edited in parallel.

## Cycle-cost impact

Successful origin fetch avoids `getBlobChunk` queries. Fallback keeps today's chunk reads.

## Risks

- CORS failures are expected; fallback must be automatic.
- Never skip the hash check.

## Size estimate

M: fetch order, hash check, fallback, tests.
