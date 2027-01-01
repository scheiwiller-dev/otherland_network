# WP-076: Reference community Open Directory canister

- Track: Governance and privacy
- Size: M
- Status: blocked
- Depends on: WP-075
- Owner approval required: No.

## Goal

Ship a minimal federated directory canister that implements the Open Directory Standard with all capability flags false.

## Why

[ADR 0011](../adr/0011-icp-native-roadmap.md): federated alternative directory canisters alongside the default open directory standard. The client can already add a directory by id; the repo has no reference community canister.

## Scope

- New Motoko actor with `getDirectoryInfo`, `listNodes`, `getNode`.
- Local deploy docs for a second directory.
- Motoko tests.
- Do not add provisioning to the community canister.

## Non-goals

- Client multi-directory merge (WP-079).
- Changing `administrator` directory methods.

## Acceptance criteria

- The reference canister answers the three standard queries.
- `protocolVersion` is `1.1.0`.
- Motoko tests.
- Client `nodes/directory/minimalDirectory.test.js` still passes.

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

- new `src/otherland_network/community_directory.mo` and `.did`
- `mops.toml`
- `icp.yaml`
- `test/`
- `docs/open-directory-standard.md` deploy note

### Must not touch

- `src/otherland_network/administrator.did`
- `src/otherland_client/src/khet/**`

## Candid / interface changes

New directory `.did` matching `docs/open-directory-standard.did`.

## Dependencies on other packages

Waits for WP-075 so Motoko/`mops.toml` work stays serial. WP-079 waits. `mops.toml` change forces FULL E2E.

## Cycle-cost impact

All three methods are queries.

## Risks

- Do not register the community canister as `administrator`.

## Size estimate

M: new actor, deploy config, tests.
