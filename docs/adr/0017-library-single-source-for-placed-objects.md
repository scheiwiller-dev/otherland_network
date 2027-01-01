# ADR 0017: Library assets are the single source for placed objects

## Status

Accepted

## Date

Sept 2026

## Context

Objects added to a TreeHouse or user node should come from one catalogue so uploads, conversions, and Starter Kit blocks are not duplicated across ad-hoc paths.

## Decision

Library assets are the single source for objects added to a TreeHouse or user node, with no duplicate upload paths.

## Consequences

The Library (`library/store.js`) holds local, converted, online, and Starter Kit GLBs. Placement resolves bytes with `resolveLibraryGlb`, then uses the khet place/upload path (`khet/upload.js` on a user node, `saveTreehouseKhet` on a TreeHouse). Room templates and Starter Kit spawn through that same pipeline. Placement copies bytes into `KhetCache` under a khet id; the Library catalogue itself is not stored in `KhetCache` (`khet/placeLocal.js`). Standard world avatars key off `libraryId`.
