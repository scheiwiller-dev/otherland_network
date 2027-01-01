# WP-075: Authorized decrypt on private-world join

- Track: Governance and privacy
- Size: M
- Status: blocked
- Depends on: WP-074, WP-042
- Owner approval required: No.

## Goal

Authorized readers decrypt private-world blobs after join. Unauthorized callers never receive usable plaintext.

## Why

[ADR 0011](../adr/0011-icp-native-roadmap.md): vetKeys envelope encryption for private worlds.

## Scope

- On join, authorized readers obtain the envelope key and decrypt.
- Banned or non-readers fail closed.
- Cache plaintext only in `KhetCache` for that principal.

## Non-goals

- Offline DMs.
- Public node encrypt.

## Acceptance criteria

- Allow-listed reader sees the scene.
- A stranger cannot decrypt.
- Unit tests for decrypt allow/deny.
- E2E: FULL; private node join.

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
- `src/otherland_client/src/nodes/`
- crypto helper from WP-074
- `src/otherland_network/user_node.mo` if key release is a method
- `src/otherland_network/user_node.did`

### Must not touch

- `src/otherland_client/src/social/` DM storage
- `src/otherland_network/administrator.did`

## Candid / interface changes

Add authorized key-release query/update if WP-074 did not. Update `.did` and bindings.

## Dependencies on other packages

WP-074 first. WP-042 lands first so `khet/load.js` is not edited in parallel. Parked WP-103 waits.

## Cycle-cost impact

Key release should be a query when vetKeys allows it.

## Risks

- Caching plaintext in a shared browser profile; key cache by principal.

## Size estimate

M: join decrypt, ACL fail-closed, tests.
