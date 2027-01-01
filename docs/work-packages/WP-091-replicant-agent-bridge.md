# WP-091: Persistent external agent bridge for Replicants

- Track: Polish
- Size: M
- Status: blocked
- Depends on: WP-061
- Owner approval required: No.

## Goal

Turn the opt-in Replicant agent bridge into a persistent connection a local or remote agent can drive, without canister LLM calls.

## Why

README future work: live LLM-controlled Replicants via persistent external agent bridges. Replicant API v1 already has an opt-in external agent bridge interface.

## Scope

- Persist bridge enablement locally.
- Reconnect after reload.
- Keep the allow-list of Replicant actions.
- No API keys in source.

## Non-goals

- Hosting an LLM.
- `cardinal` orchestration.
- Lifeform ownership.

## Acceptance criteria

- A mock agent can `say` and `moveTo` after reload.
- A disabled bridge ignores messages.
- Unit tests: extend `entities/replicantApi.test.js`.
- E2E: `@editor` Greeter still spawns.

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

- `src/otherland_client/src/entities/`
- settings toggle for the bridge
- `src/otherland_client/index.html` settings fields

### Must not touch

- `src/otherland_network/**`
- `src/otherland_client/src/khet/**`
- embedding provider keys

## Candid / interface changes

None.

## Dependencies on other packages

WP-061 owns the first `index.html` edit.

## Cycle-cost impact

None. Bridge stays off-canister.

## Risks

- A remote agent URL is untrusted input; keep the action allow-list.

## Size estimate

M: persist, reconnect, tests.
