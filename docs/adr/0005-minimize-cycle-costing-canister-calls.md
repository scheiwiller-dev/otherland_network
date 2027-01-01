# ADR 0005: Minimize cycle-costing canister calls

## Status

Accepted

## Date

Dec 2026

## Context

Update calls spend canister cycles. Directory browsing and cycle-balance display must not let one user's actions drain another user's node, and listing must stay cheap.

## Decision

Prefer queries. The directory details listing is a 0-cycle query. Cycle balance lookups run only for the caller's own nodes. Directory pages return 20 results.

## Consequences

`getAccessibleCanistersWithDetails`, `listNodes`, and the other directory reads are queries. `registry.canisterDetailsFor` always sets `cycles = null`. `paging.DEFAULT_PAGE` is 20 and `MAX_PAGE` is 50. The client pages at `DIRECTORY_PAGE_SIZE = 20`. `getOwnNodeCycles` and `getOwnedNodeCycles` are update calls and only inspect a node owned by the caller. `nodes/ownedNodes.js` paints a balance only on owned rows. `nodes/cycleGuards.js` skips redundant position, signaling, and listing calls.

Gaps versus a strict reading of the decision: `getNodeStatus` is an update call that returns cycles for the admin or for that user looking up their own node. `user_node.getCyclesBalance` is a query any caller can invoke. `getOwnNodeCycles` itself is an update because it calls the node.
