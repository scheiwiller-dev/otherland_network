# ADR 0013: Hybrid asset transfer with manifest and originUrl

## Status

Accepted

## Date

2026-12-27

## Context

Public assets can often be fetched from their original internet URL. Custom blobs still need to come from the TreeHouse host or the user node. A manifest with content hashes and `originUrl` would let clients load public assets in parallel and fall back when a fetch fails.

## Decision

Use hybrid asset transfer: a manifest plus `originUrl`, with fallback to TreeHouse or node.

## Consequences

The hybrid path is not in the code. `KhetMetadata` stores `hash` and `gltfDataRef` and has no `originUrl` or scene-manifest type. Client bytes come from canister chunks, PeerJS TreeHouse transfer, or `KhetCache` / IndexedDB. Library URL entries can fetch a GLB for placement (`library/resolve.js`), then the placed object follows the khet upload or TreeHouse cache path. README still lists hybrid manifest + origin-URL sync as future work.
