# ADR 0016: Avatars auto-climb small obstacles, stairs, and slopes

## Status

Accepted

## Date

2026-12-21

## Context

Teleporting the avatar onto stairs and low obstacles feels wrong. Tall objects should still block.

## Decision

Avatars auto-climb small obstacles, stairs, and slopes naturally rather than teleporting. Taller objects still block.

## Consequences

`avatars/avatarStep.js` configures Rapier character auto-step (`MAX_STEP_HEIGHT` 0.38 m), walkable slopes up to 45°, snap-to-ground, and smoothed visual Y. Starter Kit stairs use 0.25 m risers. Obstacles taller than the step height are not auto-stepped. Movement applies this from the world animation path.
