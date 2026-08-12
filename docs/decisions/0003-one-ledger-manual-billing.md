# 0003 — One ledger, one provisioning path; billing is manual

- **Status:** Accepted
- **Date:** 2026-08-08
- **Source:** commit `33ea4fd` · [`../business/monetization.md`](../business/monetization.md) (source of truth for money)

## Context

Four things are sold — plans, teams, seats, and marketplace items — and there is no payment gateway
integrated (and, in the Indonesian market this targets, bank transfer is the norm anyway). The risk
with several sellable things is several provisioning paths, each able to grant an entitlement, each
a place for the ledger and the grant to drift apart.

## Decision

Everything sold flows through **one ledger** (`orders`) and **one provisioning path**. `POST
/orders/request` computes the amount server-side and writes a `pending` order; an operator marking
it `paid` in `/admin/orders` is the **single act that grants anything** — an `afterChange` hook does
the provisioning. No gateway, no card on file, nothing recurring. Entitlements are resolved from the
team's live subscription on read (`resolveTeamEntitlements`), never stored per-content.

## Consequences

- There is exactly one place a grant can happen, so the ledger and entitlements cannot disagree —
  and integrating a gateway later means calling the `→ paid` transition from a webhook instead of a
  button, not rewriting provisioning.
- No scheduler exists, so subscription expiry is **lazy** (evaluated on read) and nothing is emailed
  before a term ends. → [RISKS: lazy-expiry](../RISKS.md#lazy-expiry)
- The operator is load-bearing: nothing notifies them an order arrived. → [RISKS: manual-money](../RISKS.md#manual-money)
- `plans.priceCents` is minor units platform-wide while IDR has no subunit — Rp 49.000 is stored as
  `4_900_000`. Mis-reading that is a 100× error.

> **Update, 2026-08-12** — the two consequences above about nothing being *told* are partly
> superseded by [ADR 0008](./0008-notifications-per-recipient-out-of-transaction.md): operators are
> now notified in-app when an order arrives, and buyers when it is settled. The decision recorded
> here is unchanged, and the rest still holds — expiry is still lazy, nothing is still emailed, and
> the operator is still load-bearing because the alert only reaches somebody already signed in.
