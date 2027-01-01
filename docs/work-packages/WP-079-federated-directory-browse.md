# WP-079: Federated multi-directory browse

- Track: Governance and privacy
- Size: M
- Status: blocked
- Depends on: WP-076
- Owner approval required: No.

## Goal

Browse more than one directory without leaving provisioning on the built-in Otherland directory.

## Why

[ADR 0011](../adr/0011-icp-native-roadmap.md): federated alternative directories. The client already switches one active directory; federation means listing and remembering several.

## Scope

- Remember several directory ids.
- Show which directory a row came from.
- Keep create-node on `administrator`.

## Non-goals

- Cross-directory writes.
- Changing page size.

## Acceptance criteria

- User can add the community directory and see its nodes.
- Create-node stays disabled on a directory without provisioning.
- Unit tests: `nodes/directory/*.test.js`.
- E2E: `@directory`.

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

- `src/otherland_client/src/nodes/directory/`
- `src/otherland_client/src/ui/directorySettings.js`
- `src/otherland_client/src/ui/nodesMenu*`

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/khet/**`

## Candid / interface changes

None.

## Dependencies on other packages

Needs the reference canister.

## Cycle-cost impact

Directory reads stay queries, page size 20.

## Risks

- Merging pages from two directories can duplicate canister ids; key rows by directory + id.

## Size estimate

M: multi-directory list UI and tests.
