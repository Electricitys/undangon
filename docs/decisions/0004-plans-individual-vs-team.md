# 0004 — Plans are typed individual vs team, enforced per space

- **Status:** Accepted
- **Date:** 2026-08-12
- **Source:** commit `5ec695b` · `apps/api/src/collections/Plans/features.ts` (`PLAN_KINDS`, `planSpaceMismatch`)

## Context

A personal space is one member by construction; a shared team needs more than one. Nothing stopped
a plan being bought for the wrong shape of space — the `subscription` branch of `POST
/orders/request` never even read the team — so a multi-seat plan could be bought on a personal space
(seats that can never be filled) or a single-seat plan on a shared team (a space nobody can join).
An earlier inference, `isTeamPlan = seats > 1`, existed but was implicit and left no label an
operator could set, and could not express the real edge case: a solo-designer tier that is a
*business* plan but grants one seat.

## Decision

`plans.kind` is an explicit enum — `individual | team`. A personal space may hold only an
`individual` plan; a shared team only a `team` plan. `planSpaceMismatch` is the single rule, checked
at four points (both order branches, the provisioner, and the `subscriptions` guard). A field
`validate` refuses a `team` plan with one seat, so the label can never drift from the seat count.
Selling (`canSellTemplates`) stays available on an individual tier, so a solo designer need not buy
colleagues to list a template.

## Consequences

- Existing subscriptions are grandfathered — the guard judges only a write that *moves* a
  subscription, because `resolveTeamEntitlements` writes during an ordinary read (lazy expiry) and a
  stricter guard would 400 every page for a legacy team.
- `ensureSeedPlan` never modifies an existing row, so on an existing deployment the legacy `studio`
  plan must be retired by hand rather than reshaped. → [`../ops/deploy-checklist.md`](../ops/deploy-checklist.md)
- `audience` (customer / designer / team) is kept as the **presentation** axis for the pricing page;
  `kind` is the **enforced** axis. They are deliberately not the same field — Profesional is
  `audience: designer` yet `kind: individual`.
