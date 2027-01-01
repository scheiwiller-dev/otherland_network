# WP-087: Granular object visibility and permissions

- Track: Polish
- Size: M
- Status: blocked
- Depends on: WP-078
- Owner approval required: No.

## Goal

Let builders hide objects from some roles and tighten per-khet reader/writer lists in the editor.

## Why

README future work: granular visibility/permissions. `updateKhetPermission` already exists; editor UX and role-based hide are thin.

## Scope

- Editor inspector for per-object readers/writers and a hidden-from-guests flag.
- Runtime respects the flag.
- Keep owner always able to see their objects.

## Non-goals

- Inventory.
- vetKeys (already landed).

## Acceptance criteria

- A guest does not see a hidden object.
- A builder still sees it.
- Motoko tests for permission reads.
- E2E: FULL; `@editor`.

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
- `src/otherland_network/user_node.did` if a visibility field is added
- `test/user_node.test.mo`
- `src/otherland_client/src/editor/`
- `src/otherland_client/src/khet/`

### Must not touch

- `src/otherland_network/administrator.did`
- `src/otherland_client/src/library/` catalogue internals

## Candid / interface changes

Add a visibility field only if current permission lists cannot express hide-from-guests. Update `.did` and bindings together.

## Dependencies on other packages

On the Motoko chain after WP-078. WP-089 waits.

## Cycle-cost impact

Permission writes stay builder updates. Reads stay queries.

## Risks

- Hiding an object must also hide its collider or guests will bump into invisible walls; document the chosen rule.

## Size estimate

M: inspector, runtime filter, tests.
