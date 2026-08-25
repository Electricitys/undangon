# 0049 — Launch free access is the default plan, made generous

- **Status:** Accepted
- **Date:** 2026-08-25
- **Source:** the v1 launch decision (release 2026-09-01); builds on
  [0003](./0003-one-ledger-manual-billing.md) and [0004](./0004-plans-individual-vs-team.md)

## Context

v1 launches with manual billing and a new-user funnel whose bait is the public template catalog:
an anonymous visitor picks a template, fills its content form, and registers at the moment of
submission. Two facts collide:

- The product is **already free forever** for new users structurally — registration provisions a
  personal team with no subscription, and `resolveTeamEntitlements` falls back to the plan with
  `isDefault && isActive`, which is the seeded Free tier, undated and perpetual.
- The Free tier had `marketplaceAccess: false`, so every `included` template in the catalog would
  **402 the exact user the funnel just baited** — they filled a form for a template the platform
  then refuses them.

Something had to make "free for new users at launch, limitable later" true, and the candidates
were: a coupon/promo system (does not exist, and would be new machinery days before release), a
comped subscription written per signup (a hook, a target plan row, dated rows, and a cleanup
sweep with no scheduler to run it), or the default plan itself.

## Decision

**The launch offer is one field on the seeded Free plan:** `features: { ...FREE_FALLBACK,
marketplaceAccess: true }`. Every `free` and `included` template is usable at no cost. The
watermark, the guest list (`maxGuests: 0`) and the other Free limits stay exactly as they were —
they are the upsell, and taking limits away that would later return is how early users get
burned.

Three consequences are the point:

1. **Ending the offer is one operator edit** — uncheck *Marketplace access* on the live Free plan
   row in Payload admin. Entitlements resolve lazily per request, so it takes effect immediately;
   invitations already created are copies (copy-on-use) and are untouched. No deploy can silently
   re-open it, because `ensureSeedPlan` never rewrites an existing row.
2. **`FREE_FALLBACK` keeps `marketplaceAccess: false`.** The fallback only applies against an
   empty plans table and is a floor, not a price list; the seed's "must be the same numbers"
   contract now names this one deliberate divergence. Pinned in `plans.int.spec.ts`.
3. **Attribution survives the free period.** An `included` use by a free-tier team writes
   `via: 'plan', planSlug: 'free'` to `template-usages`, so when a royalty basis is eventually
   decided (see [0016](./0016-per-item-sales-closed-until-payouts.md)), launch-period uses are
   countable — how they are *valued* is part of the unbuilt payout math, not of this decision.

## Consequences

- **Two public copy sites are coupled to the offer** and must move with it: the marketplace
  detail page's `included` line ("Included with every plan — free while the launch offer runs")
  and the Free plan's `marketingFeatures` bullet on `/pricing` ("Semua template di katalog —
  promo peluncuran"). The standing never-over-promise rule applies in both directions: while the
  offer runs, "unlocked by a paid plan" would be false; after it ends, "semua template" would be.
- Pre-existing databases (dev, staging) do not pick the seed change up — `ensureSeedPlan` is
  find-or-create — so anywhere that predates this needs the same operator edit the *end* of the
  offer needs, in reverse. The Sept 1 production database is fresh; the seed lands there.
- Revenue from `included` templates is deliberately forgone until an operator flips the field.
  Recorded in `RISKS.md` so it is a decision someone re-visits, not a default nobody remembers.
- Designers listing `included` items gain reach (every registered user can use their work) and no
  income during the offer — unchanged from before, since included uses were never priced, but
  the volume may be higher. The listing card's model copy says so plainly.
