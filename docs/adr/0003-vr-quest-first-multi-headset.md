# ADR 0003: VR targets Meta Quest first, with multi-headset input

## Status

Accepted

## Date

Dec 2026

## Context

WebXR controller layouts differ across headsets. The first shipping target is Meta Quest, and other SteamVR-class headsets such as HTC Vive still need to work.

## Decision

VR targets Meta Quest first, with clean multi-headset input so SteamVR headsets like HTC Vive work too.

## Consequences

`vr/inputActions.js` maps Quest Touch profiles first and HTC Vive profiles as fallbacks. Raw XR indices stay in that module. `vr/vrui.js` consumes semantic actions for locomotion, grab, and the spatial menu. Unit tests cover both Quest and Vive mappings.
