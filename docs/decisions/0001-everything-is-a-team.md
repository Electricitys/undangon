# 0001 — Everything is a team

- **Status:** Accepted
- **Date:** 2026-08-05
- **Source:** commit `1cd2104` · `apps/api/src/utils/ensure-personal-team.ts` · [architecture: Spaces & teams](../architecture.md#spaces--teams)

## Context

Content needs an owner and an access rule. The obvious model is per-user ownership plus a separate
notion of "shared team" bolted on later — but that means every access check branches on "is this
mine, or my team's", and every collection carries both an `owner` and a `team` with two code paths
behind them. Collaboration was always going to exist (shared spaces are a paid feature), so the
question was whether solo and shared use share machinery or fork it.

## Decision

A user's private space **is** a real `team`, flagged `isPersonal` and auto-provisioned on signup.
All content (invitations, templates, assets) carries a `team`, and the single access rule is
**membership of the content's team**. There is no per-user ownership path.

## Consequences

- One access rule (`utils/content-access.ts`) covers solo and shared use; the seat/write-scope and
  marketplace machinery inherited it for free.
- A personal space needs a stable identity: `teams.personalKey` (`personal:<userId>`) has a unique
  index, so a second personal team is physically impossible — this closed a real duplicate-team race.
- Cost: a personal team is named after its owner rather than "Personal", and legacy rows had to
  self-heal; and *everything* now depends on a team existing, so `ensurePersonalTeam` must be
  bullet-proof and race-safe (advisory lock + catch-conflict-and-refetch).
- A shared team therefore cannot be free-to-create, or it becomes the one paid-shaped object anyone
  can mint — which is why creation is operator-only (see [0003](./0003-one-ledger-manual-billing.md)).
