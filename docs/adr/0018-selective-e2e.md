# ADR 0018: Selective E2E

## Status

Accepted

## Date

2027-01-01

## Context

The Playwright suite is too heavy to run in full on every pull request, but user-facing flows still need coverage. Risky paths and nightly runs still need the full suite.

## Decision

Use selective E2E: tagged specs, a path map, smoke on every PR, and the full suite nightly and on risky paths.

## Consequences

Specs under `e2e/specs/` carry tags such as `@smoke`, `@join`, and `@portals`. `e2e/affected-map.json` maps source globs to tags. `scripts/e2e-affected.mjs` always includes `@smoke` and prints `FULL` for unmapped or high-risk paths, including canister, Candid, lockfile, and shared core changes. PRs into `dev` run the affected selection. The full suite runs on PRs into `main`, pushes to `dev`, the nightly schedule, and `workflow_dispatch`. Docs-only changes run `@smoke`. Localhost e2e sign-in uses `?e2e=1&e2eUser=` (`identity/e2eIdentity.js`, `e2e/bridge.js`).
