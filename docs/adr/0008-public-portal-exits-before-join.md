# ADR 0008: Public nodes expose portal exits before joining

## Status

Accepted

## Date

2026-12-28

## Context

A visitor choosing a destination portal needs to see exits on a public node before joining. Private nodes must not leak portal layout to unauthorized readers.

## Decision

Public nodes expose portal exits before joining. Private nodes expose them only to authorized readers.

## Consequences

`user_node.getPortals` uses `presence.canReadPortals`. A banned caller gets an empty list. A public node returns portals to anyone else. A private node requires `canReadWorld` (owner, reader, or in-session). The client mirrors this in `portals/portalAccess.js`. Destination pickers query `getPortals` through `portals/destinationQuery.js`. New nodes default `nodeIsPublic` to false.
