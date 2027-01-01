# WP-064: Recurring directory-listing fee

- Track: Economics
- Size: M
- Status: blocked
- Depends on: WP-090
- Owner approval required: Yes before mainnet or charging real ICP.

## Goal

Charge a tiny recurring directory-listing fee/lease so the directory stays lean. Unpaid listings drop from public pages.

## Why

[ADR 0012](../adr/0012-user-funded-node-economics.md): a small recurring directory-listing fee applies later.

## Scope

- Lease expiry on listed nodes.
- Owner renews from Wallet on the local replica.
- Expired nodes stay reachable by direct id for the owner, hidden from public pages.

## Non-goals

- Changing Open Directory page size.
- Mainnet billing.

## Acceptance criteria

- An expired lease hides the node from `listNodes` public pages.
- Renew restores the listing.
- Motoko tests for expiry.
- E2E: FULL; `@directory`.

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

- `src/otherland_network/administrator.mo`
- `src/otherland_network/administrator.did`
- `src/otherland_network/administrator/registry.mo`
- `test/administrator.test.mo`
- `src/otherland_client/src/ui/` wallet and directory

### Must not touch

- `src/otherland_client/src/khet/**`
- Open Directory required methods beyond listing visibility

## Candid / interface changes

Add lease fields and renew method on `administrator`. Update `.did` and bindings.

## Dependencies on other packages

Last Motoko economics package. Needs dissolution accounting, lifeform owners, and a free `administrator.did`.

## Cycle-cost impact

Renew is one update. Listing stays a query.

## Risks

- A fee that hides a node without notice will look like data loss. Show lease state in Node Settings.

## Size estimate

M: lease clock, renew, listing filter.
