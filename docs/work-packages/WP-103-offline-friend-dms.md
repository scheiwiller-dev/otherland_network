# WP-103: Friend-only persistent offline DMs

- Track: Parked
- Size: L
- Status: parked
- Depends on: WP-075, WP-081
- Owner approval required: No.

This package is **parked**. Do not start it unless the owner asks.

## Goal

Store friend-only DMs so they survive both users being offline, encrypted with the vetKeys work.

## Why

[ADR 0011](../adr/0011-icp-native-roadmap.md) names future friend-only offline DMs. The owner deferred this.

## Scope

- Split before implementation.
- Friend ACL, ciphertext store, inbox UI.

## Non-goals

- Starting this work now.
- Public message boards.

## Acceptance criteria

- A later unpark PR must split this into S/M packages with Motoko tests and `@presence` E2E.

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

- future `social/`; possibly `administrator` or a mailbox canister

### Must not touch

- Do not start while parked.

## Candid / interface changes

Likely new mailbox methods; decide at unpark.

## Dependencies on other packages

Parked. Needs vetKeys decrypt and live DM UI.

## Cycle-cost impact

Inbox reads must be queries. Writes rate-limited.

## Risks

- L size; privacy bugs.

## Size estimate

L, parked. Split before work.
