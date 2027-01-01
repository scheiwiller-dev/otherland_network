# WP-072: Voting and Wait-for-Quiet execution

- Track: Governance and privacy
- Size: M
- Status: blocked
- Depends on: WP-071
- Owner approval required: No.

## Goal

Vote on proposals and execute them only after a Wait-for-Quiet window with no opposing vote.

## Why

[ADR 0011](../adr/0011-icp-native-roadmap.md): Wait-for-Quiet governance.

## Scope

- Vote yes/no.
- Quiet timer resets on a new opposing vote.
- Execute a small allow-list of actions (for example set node-creation cap).
- Failed execute leaves the proposal visible.

## Non-goals

- Public token voting.
- Lifeform orchestration.

## Acceptance criteria

- A quiet yes executes after the window.
- A late no resets the window.
- Motoko tests with a fake clock or injected time.
- E2E: FULL admin vote path if time can be advanced; otherwise Motoko tests plus admin UI render.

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

- `src/otherland_network/administrator.mo`
- `src/otherland_network/administrator.did`
- `test/administrator.test.mo`
- `src/otherland_client/src/ui/adminPanel.js`

### Must not touch

- `src/otherland_network/user_node.did`
- `src/otherland_client/src/khet/**`

## Candid / interface changes

Add vote and execute methods. Update `.did` and bindings.

## Dependencies on other packages

WP-071 first. WP-074 and WP-077 wait.

## Cycle-cost impact

Vote and execute are updates. Reads stay queries. No heartbeat updates.

## Risks

- Time in Motoko tests; inject a clock helper rather than sleeping.

## Size estimate

M: vote, quiet timer, execute allow-list.
