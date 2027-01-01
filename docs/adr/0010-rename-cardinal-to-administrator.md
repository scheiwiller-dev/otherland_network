# ADR 0010: Rename cardinal to administrator

## Status

Accepted

## Date

2026-12-27

## Context

The directory and factory canister was named `cardinal`. That name is reserved for a future autonomous world-balancing, maintenance, and lifeform orchestration system.

## Decision

Rename `cardinal` to `administrator` (registry, admin, governance). Reserve `cardinal` for future autonomous world balancing, maintenance, and lifeform orchestration.

## Consequences

The actor, Candid, `mops.toml`, and `icp.yaml` use `administrator`. The client binds `CANISTER_IDS.ADMINISTRATOR` and has no `CARDINAL` canister id (`nodes/administratorRename.test.js`). Open Directory docs state that `cardinal` is not a directory canister. No `cardinal` actor exists in the tree.
