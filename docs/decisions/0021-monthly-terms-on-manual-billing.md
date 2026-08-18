# 0021 — A monthly term is a second plan row, and it does not renew

- **Status:** Accepted
- **Date:** 2026-08-18
- **Source:** `apps/api/src/seeds/plans.ts` · `apps/web/components/pages/welcome/pricing.tsx` ·
  deep dive [`../business/monetization.md`](../business/monetization.md) §6–§7

## Context

Until now the business tiers were sold on one term only. The seed said why, and the reasoning was
sound: there is no payment gateway and no scheduler, so a term is a bank transfer an operator
confirms by hand. Twelve of those a year per customer is twelve chances for one to be missed, and
a missed one does not warn anybody — [`../RISKS.md#lazy-expiry`](../RISKS.md#lazy-expiry) — it
just lapses the subscription on the next read and drops a paying team to the free tier.

What that reasoning left out is the customer standing in front of Rp 1.490.000 as the *entry*
price for a designer tier. An annual-only price list makes the cheapest way in twelve times more
expensive than it needs to look, and the objection to monthly was never that customers do not
want it — it was that the rails make it expensive to operate.

Three shapes were available. A second price field pair on `plans` (`priceCentsMonthly`) would
have kept one row per tier and forced every reader of `priceCents` to learn which term it meant.
A derived "≈ Rp 124.167/mo, billed yearly" label would have changed no data at all, but sells a
monthly *appearance* on a yearly commitment — the class of claim the project rule about public
pages exists to stop. The third is a second row.

## Decision

**Each business tier exists as two `plans` rows — one `yearly`, one `monthly` — carrying the same
`name` and the same `features`, and differing only in `interval` and price.**

- Nothing about the rails changes. `PLAN_INTERVALS` already held `monthly`,
  `INTERVAL_MONTHS.monthly` already bought one month in `Orders/provisioning.ts`, and
  `toPublicPlan` already published `interval`. There is no migration and no new column.
- **The two rows are paired by `name`, not by a column.** `/pricing` finds a yearly plan's
  monthly sibling by matching names inside an audience group, and uses the pair only to compute
  the advertised saving. A rename costs the saving label; it can never cost a price.
- **Yearly is priced at ten months** (Rp 1.490.000 against Rp 1.788.000 annualised;
  Rp 3.990.000 against Rp 4.788.000). The ~17% is not a loyalty reward — it is the operational
  risk above, priced.
- **A monthly card must say that it lapses rather than renews.** "per month" beside a price is
  read everywhere else as a card being charged on a schedule; here nothing is. The term note on
  the card is not decoration, it is the honest half of the price.
- A team plan sold monthly **must** carry a monthly `seatPriceCents`. An empty seat price is what
  makes a tier single-seat, so omitting it would ship a five-seat plan that can never grow.

## Consequences

**Easier:** the entry price for the business side drops by an order of magnitude without
discounting the product, and the yearly tier now has something to be cheaper *than* — an
unanchored annual price argues with nothing.

**Harder, and this is the standing cost:** every monthly customer is twelve transfers to make and
twelve orders to confirm, on rails that neither remind nor charge. The failure is quiet — no
warning before a term ends, and lazy expiry means the drop to the free tier surfaces as somebody
losing a feature rather than as an alert. **A monthly customer base is the strongest argument yet
for the scheduler and the gateway**; recorded here so that the next person to price a tier knows
the discount is holding that risk, and the next person to build the scheduler knows why it
matters more than it did.

**Foreclosed for now:** nothing recurs, so "monthly" on this page means "a one-month term you
renew by hand". If a gateway lands, these rows are what it subscribes — the shape does not have
to change, only the thing that pays them.
