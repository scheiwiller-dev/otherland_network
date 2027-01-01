# ADR 0011: ICP-native roadmap

## Status

Accepted, not yet implemented

## Date

2026-12-27

## Context

Otherland is an ICP application. Later protocol work should stay canister-native: governance without a token, sovereign digital lifeforms, reverse-gas UX, private-world encryption, and federated directories.

## Decision

Follow an ICP-native roadmap: token-free NNS-style Wait-for-Quiet governance with a solo-dev genesis neuron bootstrap; canister-native sovereign digital lifeforms that can own their own node or TreeHouse; zero-crypto reverse-gas UX; vetKeys envelope encryption for private worlds and future offline DMs; federated alternative directory canisters alongside a default open directory standard.

## Consequences

None of the governance, lifeform, reverse-gas, or vetKeys pieces exist in Motoko or the client today. README lists them under Future Roadmap.

What does exist: `administrator` is the default directory; the Open Directory Standard (`docs/open-directory-standard.md`) lets the client add alternative directory canisters; `getDirectoryInfo` / `listNodes` / `getNode` are queries. Admin claim is a one-time setup token (`claimAdmin`), not Wait-for-Quiet governance. Digital lifeforms are not canister-native owners of nodes or TreeHouses; the client has a local Replicant API only.
