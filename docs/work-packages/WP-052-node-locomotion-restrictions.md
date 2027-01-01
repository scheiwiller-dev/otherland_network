# WP-052: Node locomotion method restrictions

- Track: Voice and locomotion
- Size: M
- Status: blocked
- Depends on: WP-051, WP-044, WP-043
- Owner approval required: No.

## Goal

Let a node restrict specific methods such as flying. The user still picks among methods the node allows.

## Why

[ADR 0015](../adr/0015-spatial-voice-cap-and-locomotion.md): nodes may only restrict specific methods such as flying.

## Scope

- Owner/builder setting: disallow fly (and later other named methods).
- On join, clamp the user pref to allowed methods and explain the clamp in the HUD.
- TreeHouse host can set the same restriction locally.

## Non-goals

- Forcing a single locomotion style.
- Voice cap.

## Acceptance criteria

- A no-fly node ignores the user's fly pref and shows why.
- A node with no restriction honors fly.
- Motoko tests for the setting.
- E2E: FULL; `@node-settings` covers the toggle.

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

- `src/otherland_network/user_node.mo`
- `src/otherland_network/user_node.did`
- `test/user_node.test.mo`
- `src/otherland_client/src/ui/nodeSettings.js`
- `src/otherland_client/src/storage/treehouseStore.js`
- locomotion restriction helper consumed by WP-051 movement

### Must not touch

- `src/otherland_network/administrator.did`
- `src/otherland_client/src/runtime/spatialAudio.js`
- `src/otherland_client/src/world/movement.js`

## Candid / interface changes

Add locomotion restriction fields and getter/setter on `user_node`. Update `.did` and bindings together.

## Dependencies on other packages

Needs fly prefs, TreeHouse export, and the `user_node` chain through WP-044. Do not edit `world/movement.js`; WP-051 already owns the fly path and reads the restriction helper. WP-084 waits.

## Cycle-cost impact

Setting write is one update. Join reads a query.

## Risks

- Do not let a node force fly on. Restrictions only remove methods.

## Size estimate

M: Candid setting, clamp on join, tests.
