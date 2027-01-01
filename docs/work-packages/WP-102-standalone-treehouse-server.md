# WP-102: Standalone headless TreeHouse server

- Track: Parked
- Size: L
- Status: parked
- Depends on: WP-043, WP-034
- Owner approval required: No.

This package is **parked**. Do not start it unless the owner asks.

## Goal

Run a headless self-hosted TreeHouse server that speaks the same handshake as the browser host.

## Why

README longer-term extras and owner lower priority: standalone TreeHouse server.

## Scope

- Split before implementation.
- Headless host, export import, signaling.

## Non-goals

- Starting this work now.

## Acceptance criteria

- A later unpark PR must split this into S/M packages.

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

- future server package; `treehouse/`; `network/`

### Must not touch

- Do not start while parked.

## Candid / interface changes

None expected.

## Dependencies on other packages

Parked. Needs TreeHouse export and finished signaling.

## Cycle-cost impact

Keep `administrator` off the signaling path.

## Risks

- L size; must split.

## Size estimate

L, parked. Split before work.
