# 0016 — Per-item sales are closed until payouts exist

- **Status:** Accepted
- **Date:** 2026-08-16
- **Source:** `apps/api/src/marketplace/paid-items.ts` · deep dive
  [`../business/monetization.md`](../business/monetization.md) §7

## Context

The marketplace sells on three terms: `free`, `included` (a paid plan unlocks it) and `exclusive`
(bought once, at the designer's price). All three ship and all three work.

Money *in* is not the problem. Manual billing ([ADR 0003](./0003-one-ledger-manual-billing.md))
already carries plans, teams and seats end to end: a customer transfers by bank quoting an order
number, an operator marks the order paid, and `provisionOnPaid` grants the entitlement. An
`exclusive` purchase runs on exactly those rails and would complete today.

Money *out* does not exist. `/studio/earnings` is a report with no wallet behind it, nothing
computes a royalty for a plan-`included` use — those are counted, not priced — and there is no
payout mechanism of any kind. So the one thing an `exclusive` sale is guaranteed to produce is a
platform holding a designer's 70% with no way to forward it.

That asymmetry is specific to `exclusive`. A `free` listing owes nobody anything. An `included`
one earns the platform a subscription and the designer a recorded use, which is a weaker promise
but a keepable one once its copy stops implying a rate that does not exist. Only per-item sales
create a debt at the moment of purchase.

Three options were on the table: ship it and reconcile payouts by hand; remove `exclusive` from
`LISTING_MODELS` outright; or gate the write paths behind a flag.

## Decision

**`exclusive` is refused on both write paths, behind `MARKETPLACE_PAID_ITEMS`, defaulting to
off.** Setting a priced model is refused by all three `PATCH /<slug>/listing/:id` endpoints, and
`purchaseProblem()` refuses the three `*_purchase` order types. `free` and `included` are
untouched.

**The enum and the resolvers are deliberately not changed.** `LISTING_MODELS` still has three
members, and `resolveTemplateAccess` / `resolveBlockAccess` still answer `needs_purchase` for any
row listed as `exclusive` before the pause.

**The ways out stay open while the flag is off.** A legacy priced row can still be converted to
`free` or `included` and still be taken down. Only *creating* and *advertising* one are refused.

## Consequences

**What it makes easy.** Turning per-item sales on is one environment variable in each app plus a
web rebuild — not a migration, not a schema change, and not a re-review of the entitlement code.
The integration suite pins both states (`withPaidItemsOpen()` in `marketplace.int.spec.ts`), so
the open behaviour cannot rot while it is switched off.

**What it forecloses.** Designer revenue, for now. The marketplace becomes a distribution channel
rather than a shop, and the plan tiers that grant `canSellTemplates` grant the right to *list*.
Their marketing copy was changed to match — that copy has to change back in the same commit that
flips the flag, along with step 4 of the public `for-designers` section.

**The trap it creates.** Nothing about a row's stored data says the shop is closed, so a
`listed` + `exclusive` item from before this landed still renders a price and a Buy button that
the API now refuses. Auditing and settling those is a pre-deploy step in
[`../ops/deploy-checklist.md`](../ops/deploy-checklist.md), not something the code does.

**Why not delete the enum value.** It would cost a Postgres enum migration across three
collections plus their versioned `_v` mirrors — and, far worse, a resolver that no longer
recognised the model it was reading would be one refactor away from handing a paid design out for
free. A flag fails closed; a deletion fails open.
