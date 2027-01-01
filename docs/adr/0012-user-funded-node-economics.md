# ADR 0012: User-funded node economics

## Status

Accepted, not yet implemented

## Date

2026-12-27

## Context

Today `administrator` spends its own cycles to create a `user_node`. The intended later model is that users fund their own nodes once a wallet and payment flow exist, without putting mainnet or real money in play without owner approval.

## Decision

Add a configurable node-creation cap on `administrator`. Later, once a wallet and payment flow exist, users fund their own `user_node` with an initial cycle deposit rounded so `administrator` keeps a slight surplus. Dissolution costs are prepaid at creation so dissolving is free and refunds remaining cycles. A small recurring directory-listing fee applies. No mainnet or real money without owner approval.

## Consequences

No wallet, user deposit, prepaid dissolution, refund, or directory-listing fee exists in the actors or client.

What exists today: `requestCanister` allows one node per principal by returning the existing id; there is no configurable cap N. Provisioning spends Administrator cycles (`CREATE_CANISTER_CYCLES` 1.2T, refused below 2.5T). `topUpNodeCycles` is admin-only. README lists wallet and user-funded economics as future work. Standing rules still forbid mainnet or real-money flows without owner approval.
