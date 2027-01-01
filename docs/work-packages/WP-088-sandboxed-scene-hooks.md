# WP-088: Sandboxed role-gated triggers and short scene hooks

- Track: Polish
- Size: M
- Status: blocked
- Depends on: WP-003
- Owner approval required: No.

## Goal

Run role-gated object triggers and short scene hooks (≤10 s) in a sandbox. No unrestricted `eval`.

## Why

README future work: sandboxed role-gated object triggers and short (≤10 s) scene hooks. `interactions/scriptHook.js` is a stub that no-ops without a handler.

## Scope

- Register a sandbox that can call a small allow-list (`move`, `say`, `toggle light`).
- Kill hooks after 10 s.
- Only builder/owner can attach a hook.
- Guests can fire allowed triggers.

## Non-goals

- Full user scripting language.
- Replicant LLM bridge (WP-091).

## Acceptance criteria

- A hook that runs longer than 10 s is stopped.
- A guest cannot attach a hook.
- Unit tests: extend `interactions/scriptHook.test.js`.
- E2E: `@editor` and `@worldstate`.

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

- `src/otherland_client/src/interactions/scriptHook.js`
- `src/otherland_client/src/behaviors/`
- `src/otherland_client/src/editor/` inspector

### Must not touch

- `src/otherland_network/**` unless a persist field is required
- `esprima` replacement

## Candid / interface changes

None expected.

## Dependencies on other packages

WP-003 first so picking/triggers share the finished BVH path. Parked WP-101 waits.

## Cycle-cost impact

Hooks stay client-side unless they already write `worldState`.

## Risks

- Sandbox escape via prototype tricks; freeze the allow-list API.

## Size estimate

M: sandbox, timeout, role gate, tests.
