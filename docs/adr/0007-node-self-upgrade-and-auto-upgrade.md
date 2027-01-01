# ADR 0007: Node owners can upgrade their node and opt into auto-upgrade

## Status

Accepted

## Date

2026-12-28

## Context

Each `user_node` runs the WASM stored on `administrator`. Owners need a way to upgrade their own node, and opted-in nodes need a bounded path onto a newly published WASM.

## Decision

Node owners can upgrade their own node from Node Settings and opt into auto-upgrade. `administrator` upgrades opted-in nodes in bounded batches by Wasm version.

## Consequences

Node Settings calls `upgradeNode`, with `upgradeCanister` as fallback (`ui/nodeSettings.js`). Owners set `setNodeAutoUpgrade`. Admin `uploadWasmModule` fingerprints the WASM (`lifecycle.wasmFingerprint`) and upgrades up to 25 opted-in nodes whose stored hash differs. Admin `upgradeAutoUpgradeNodes` runs another batch of 25. Upgrades keep Wasm memory (`ic_management.mo`).
