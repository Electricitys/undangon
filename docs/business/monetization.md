# Monetization — the business process

> **This document describes what the code does today, not what it should do.**
> Where the two disagree, the code is right and this file is the bug. Every
> "not built" note below is a statement of fact, checked against the running
> application — not a roadmap.
>
> `PROJECT_BRIEF.md` covers architecture and defers here for money.
> The public [legal pages](../../apps/web/app/(public)/(legal)/) are what customers
> are *promised*; nothing here may contradict them.
>
> **Last verified against the code:** 25 August 2026.
>
> **The v1 launch offer (2026-09-01) is live in the seed:** the Free (default) plan grants
> `marketplaceAccess`, so every `included` template is free to use until an operator unchecks
> that field on the live plan row. See §2 (Customer), §7, and
> [ADR 0049](../decisions/0049-launch-free-access-through-the-default-plan.md).
>
> **Per-item sales (`exclusive`) are currently closed.** The model exists, the rails
> exist, and every entitlement check still honours a row that carries it — but both
> write paths are refused behind `MARKETPLACE_PAID_ITEMS`, which defaults to off,
> because there are no payouts. Read every `exclusive` passage below as *what the
> code does when the flag is on*; §7 says what is refused while it is off.
> → [ADR 0016](../decisions/0016-per-item-sales-closed-until-payouts.md)

---

## 1. The model in one page

Undangon makes money four ways, and all of them run through one ledger.

| Stream | What is sold | Who pays | Who is paid |
|---|---|---|---|
| **Plans** | A tier with enforced limits, per team | The team owner | The platform |
| **Teams** | A shared space, created by the purchase itself | Its buyer | The platform |
| **Seats** | One extra person on a team's plan | The team owner | The platform |
| **Marketplace** | A **template**, a **block** (one section), a **block pack** (a matching set), or plan-included access to many | A customer | The designer, minus a platform cut — **paused, see §7** |

**The marketplace sells three kinds of thing on one set of rails.** Templates,
blocks and packs share the `listing` group, the three sale models, the review
lifecycle, the revenue split, the `orders → licenses` provisioning path and the
append-only usage ledger. What differs is the *unit* and where it is bought: a
template is chosen before you start (`/catalog`), a block is bought **inside the
editor** at the moment you drag it in. Detail:
[`../features/block-marketplace.md`](../features/block-marketplace.md).

**There is no payment gateway.** Every purchase is a *request* recorded in-app, a
bank transfer made out of band, and an operator confirming it. That is a
deliberate stage, not an omission: it lets plans and templates be sold and
enforced before any PCI surface exists. Nothing recurs, nothing auto-charges, and
no card details are stored anywhere.

**The billable subject is always the `team`.** A personal space *is* a team
(`isPersonal`, unique `personalKey`), so one subscription row covers solo and
shared use with a single resolution path. Nothing is ever billed to a user.

**A shared team cannot be created, only bought.** `canCreateTeam` refuses every
non-admin write to `teams`; the only customer route is a `team_create` order,
and `provisionTeam` creates the row when an operator confirms the transfer.
Only the personal space is free, and it is provisioned automatically, one per
user. Before this, a team was the one paid-shaped object anyone could mint for
nothing — and each carried its own free-tier quota, so a loop over `POST /teams`
was unmetered storage with extra steps.

---

## 2. Actors — who can do what

Read this section first to answer "can X do Y".

### Customer (any signed-in user, `roles: ['user']`)
- Create invitations, upload assets, publish pages — subject to their team's plan.
- Use `free` marketplace templates; use `included` ones if their plan grants it —
  **which, during the launch offer, the default Free plan does**
  ([ADR 0049](../decisions/0049-launch-free-access-through-the-default-plan.md)):
  the seeded Free tier carries `marketplaceAccess: true`, so a fresh account can
  use every listed template at no cost. Such uses still write
  `via: 'plan', planSlug: 'free'` to `template-usages`, so attribution survives
  the free period; how a royalty pool eventually *values* them is part of the
  unbuilt payout math. Buying an `exclusive` one is **refused while per-item
  sales are closed** — an order request for one 400s, whatever the row says.
- Start all of that **before having an account**: the anonymous onboarding
  funnel (`/start/[slug]`) collects a listed template's content-field answers
  from a signed-out visitor and creates the invitation at registration. The
  entitlement and quota checks are unchanged — the funnel only moves *when* the
  form is filled, never *who may create*.
- Request a plan upgrade for a space they own, and withdraw that request while it
  is unpaid.
- **Buy a team** — request one; they do not own it until the order is paid.
- Ask to join a team via a share link.
- **Cannot create a team directly.** `POST /teams` is admin-only.

### Team owner (`teams.owner` — **not** `members[].role`)
`members[].role` exists in the schema and is read by *nothing*. `teams.owner` is
the only role with power, and it is the only one access control checks.
- Everything a customer can, plus:
- Add and remove members, rename and delete the team.
- **Buy seats** — the only actor who can.
- Approve or decline join requests; regenerate the join link.

### Designer (`roles: ['designer']`, or `admin`)
- Author templates (`/templates` is role-gated by `requireRole(DESIGNER_ROLES)`).
- Set marketplace terms and submit a template for review.
- See earnings: sales of their templates and every use of them.
- **Cannot** approve their own listing, set the platform's cut, or write a review
  note — all three are admin-only fields.

### Operator (`roles: ['admin']` or `['system-admin']`)
- Mark orders paid, canceled, refunded. **This is the only way money becomes an
  entitlement.**
- Grant, extend and cancel subscriptions directly (comps, partners, migrations).
- Approve, reject and take down marketplace listings.
- Edit the price list in Payload admin (`:3001/admin/collections/plans`).
- Exempt from every quota — an operator fixing an account must not be blocked by
  that account's plan.

---

## 3. Lifecycles

### `orders.status` — the money record
```
            ┌────────► paid ────────► refunded
pending ────┤          (provisions)   (reverses nothing — see §7)
            └────────► canceled
```
- `pending` → `paid` is the **only** transition that grants anything.
- The buyer may self-cancel a `pending` order (`PATCH /orders/cancel/:id`). A
  `paid` one is a refund question and only an operator can touch it.
- Nothing else may write `orders`: create/update/delete are admin-only, because
  `amountCents` and `status` live on the same row, so a client-authored order is
  a client-authored price.

### `subscriptions.status` — the team's plan
```
trialing ─┐
          ├─► active ─┬─► past_due ─┐
          │           ├─► canceled ─┼─► (team falls back to the default plan)
          └───────────┴─► expired ──┘
```
- Only `active` and `trialing` grant anything (`isLiveStatus`). `past_due`
  deliberately does not: with manual billing, "past due" means the transfer never
  arrived, and a grace period nobody can revoke is a free plan with extra steps.
- **Expiry is lazy.** There is no scheduler. `resolveTeamEntitlements` treats a
  past `currentPeriodEnd` as expired *on read* and best-effort flips the row.

### `listing.status` — the shop (templates, blocks and packs alike)
```
none ──► pending ──┬─► listed ──┬─► delisted ──┐
  ▲                │            └─► none       │
  │                └─► rejected ──► pending    │
  └───────────────────────────────────────────-┘
```
- A **designer** may: `none→pending`, `pending→none` (withdraw),
  `listed→none` (take down their own), `rejected→pending`, `delisted→pending`.
- An **operator** may do everything, including `pending→listed` and
  `→rejected`/`→delisted`.
- The full graph is `DESIGNER_LISTING_TRANSITIONS` / `ADMIN_LISTING_TRANSITIONS`
  in `apps/api/src/collections/Templates/listing.ts`.

### Seats — the grace states
A team is in one of three states, derived rather than stored as a status:

| State | Condition | Effect |
|---|---|---|
| Within seats | `members ≤ seats` | Everyone writes |
| **In grace** | over seats, `teams.seatGraceUntil` in the future | Everyone still writes |
| Restricted | over seats, grace elapsed or absent | Members beyond the seat count are **read-only** |

Grace is opened by `resolveTeamEntitlements` on the same lazy branch that expires
a subscription, and closed by `provisionSubscription` when the team pays again.

---

## 4. The flows

### 4a. Upgrading a plan
1. `/billing` → **See plans** → `/billing/upgrade`, a full-screen three-step flow
   (`components/pages/panel/billing/upgrade-flow.tsx`).
2. Choose → review what changes → confirm. `POST /orders/request`
   (`Orders/endpoints/order-request.ts`) reads the price from `plans.priceCents`
   — **never from the request body** — and writes a `pending` order with a
   quotable `orderNumber`.
3. Customer transfers, quoting that number. The order stays visible on `/billing`.
4. Operator marks it paid in `/admin/orders`. `provisionOnPaid`
   (`Orders/provisioning.ts`) creates or extends the subscription. Early renewal
   *extends* rather than restarting; purchased seats are carried across.
5. Terms lapse rather than renew. Nobody can be charged without starting a new
   order.

### 4b. Buying a team
1. `/teams` (or the space switcher) → **New team** →
   `components/pages/panel/create-team-dialog.tsx`. Name it, pick a plan.
2. `POST /orders/request` with `type: 'team_create'`, a `teamName` and a `planId`.
   Refused without a name, and refused for any plan not marked `kind: 'team'` —
   an individual "shared" space is room for nobody but the owner. The plan list in
   the dialog is filtered the same way, so the rule is met as a shorter list
   rather than as a failed submit. The seat count still backs the label up: a
   `validate` on `plans.kind` refuses a team plan granting one seat, so the two
   cannot drift apart in either direction.
3. **The order is billed to the buyer's personal space.** The team it buys has no
   id yet, and putting the order there is what places it under the same
   one-open-order-per-space rule as every other purchase — so a customer can never
   hold two order numbers against one transfer.
4. Paid → `provisionTeam` creates the team (owner = `requestedBy`, one member, a
   fresh join code) and then subscribes it to the plan, both inside the order's
   transaction. Nothing exists until this step: an unpaid order puts no space in
   anyone's switcher.
5. `teams.originOrder` points back at the order, **uniquely** — that index, not a
   read-then-write check, is what makes two operators clicking "Mark paid"
   together produce one team rather than two.

**A plan belongs to one shape of space, and this is enforced.** Every plan is
`kind: 'individual'` or `kind: 'team'`; a personal space may hold only the first,
a shared team only the second. Both plan branches of `POST /orders/request` check
it, `provisionSubscription` checks it again for orders typed by hand in the admin,
and a `beforeChange` on `subscriptions` closes the comped-grant path around both.

The reason is arithmetic rather than policy: a personal space is one member by
construction, so a multi-seat plan bought there is capacity that can never be
filled, and a shared team on a single-seat plan is a space nobody can be invited
into. The customer meets the rule as a **shorter list** — the upgrade flow and the
create-team dialog both filter to the kind the space can hold — plus a route
onward, because someone already on the top plan for their space is the readiest to
spend more.

This reverses the earlier position, which allowed a multi-seat plan on a personal
space and called the unusable seats "the price of a single price list". What
changed is that there is now more than one price list: the tiers split into an
event side and a business side, so the plan a solo designer wants exists as an
individual tier rather than only as a team one.

**Selling is not a team feature.** `canSellTemplates` lives on **Profesional**, an
`individual` tier — one seat, bought on a personal space. A solo designer listing a
template is the commonest creator there is, and Canva Pro, Figma Professional and
Webflow's Freelancer plan all work the same way; gating it behind a shared space
would mean buying colleagues you do not have in order to sell. The team tiers are a
superset, not the only door to the marketplace.

**`kind` is not `audience`.** `audience` groups the columns on `/pricing`
(`customer` is the event side; `designer` and `team` are the business side) and is
enforced nowhere. Profesional is the case that keeps them apart: pitched at
designers, sold beside the team tiers, and still an individual plan.

**Each business tier is two rows, one per term.** Profesional and Agency are sold
`monthly` *and* `yearly`, as sibling rows carrying the same `name` and the same
`features` and differing only in `interval` and price — `profesional` /
`profesional-monthly`, `agency` / `agency-monthly`. Yearly is priced at ten months
(Rp 1.490.000 against Rp 1.788.000 annualised; Rp 3.990.000 against Rp 4.788.000),
which is the manual-billing risk in §7 priced rather than a loyalty discount. The
pair is joined by `name` and nothing else: `/pricing` matches names inside an
audience group to quote the saving, so a rename costs the label and never a price.
A team tier sold monthly carries a monthly `seatPriceCents` (Rp 59.000) for the
same reason the yearly one carries Rp 590.000 — an empty seat price is what makes a
tier single-seat. → [ADR 0021](../decisions/0021-monthly-terms-on-manual-billing.md)

### 4c. Buying seats
1. `/teams/edit/[id]` → **Add seats** (owner only, shared teams only, and only
   when the current plan has a `seatPriceCents`).
2. `POST /orders/request` with `type: 'seat_addon'` and a `quantity`. Refused if
   the team is personal, the caller is not the owner, there is no live
   subscription, or the plan sells no seats.
   `amountCents = plan.seatPriceCents × quantity`.
3. Paid → `provisionSeats` sets
   `subscriptions.seats = (existing ?? planSeats) + quantity`. **Additive** — writing
   the quantity alone would reduce a team that had bought seats before.

### 4d. Adding a person
Two routes, one rule.
- **Direct:** the owner types an email or username on `/teams/edit/[id]`. Works
  only for someone who already has an account, and adds them with no consent step.
- **Join link:** `GET/POST /teams/join/:code` behind `/join/[code]`. The link is a
  random 16-character capability (`Teams/join-code.ts`), pasted into WhatsApp.
  Opening it creates a **pending request**; the owner approves on the team page.
  A pending request **holds no seat**, so a queue may exceed the limit.
  Regenerating the code revokes every copy of the old link.

Either way the write lands on `teams.members`, so `enforceSeatQuota` is the single
thing that decides whether there is room.

### 4e. Buying and using a template
1. `/marketplace` (public, indexable) → a listing page → **Buy this template**.
2. `POST /orders/request` with `type: 'template_purchase'`. The price comes from
   `templates.listing.priceCents`; the revenue split is **frozen onto the order**
   at request time, so changing the platform's cut never re-prices a past sale.
3. Paid → `provisionLicense` issues a `licenses` row, idempotent through the
   unique `licenseKey`.
4. Using it goes through `POST /invitations/from-template`, which resolves the
   entitlement *before* reading the design, copies server-side, and appends a
   `template-usages` row recording **which** entitlement applied.

### 4e-bis. Buying and using a block
Same transaction, different moment. A block is bought where it is used.

1. In the editor's **Library** panel every listed block is visible, with its cover
   and price; the locked ones are badged rather than hidden. That is safe because
   `blocks.content` is withheld by field access — the panel advertises the block
   without shipping the design.
2. Dragging an unlocked one calls `POST /blocks/use/:id`, which resolves the
   entitlement, returns the fragment and appends a `block-usages` row. It is the
   **only** route that returns a fragment; there is deliberately no anonymous
   by-slug equivalent of `/templates/public/:slug`.
3. A locked one opens a dialog **in the canvas**: `needs_purchase` records a
   `block_purchase` order and shows the same transfer instructions `/billing`
   uses; `needs_plan` saves the canvas first, then links to `/billing/upgrade`.
4. Paid → the same `provisionLicense`, writing `licenses.block`.

A **pack** works identically with `type: 'block_pack_purchase'`, except that the
licence is written against the *pack* and membership is resolved live at
entitlement time (`licensedBlockSources`). One consequence is a feature, not an
accident: **a designer who adds a block to a pack gives it to everyone who already
bought that pack.**

### 4f. Listing a template, block or pack
Designer sets terms and submits (`PATCH /<templates|blocks|block-packs>/listing/:id`)
→ validated for completeness → operator approves in `/admin/marketplace` (one queue,
three tabs) → it appears in the shop. Rejection carries a note the designer sees.

Completeness differs by kind, because what a buyer can see differs:

| Kind | Must have |
|---|---|
| Template | description · generated preview · published · price if exclusive |
| Block | description · a **role** that is not "other" · a **cover** (there is no page to preview) · a non-empty fragment · published · price if exclusive |
| Pack | description · cover · **≥2 blocks** · every member owned by the seller · **no member priced at or above the pack** · published · price if exclusive |

The last pack rule is about the offer rather than the artefact: a bundle dearer
than its parts is a strictly worse deal that the buyer only discovers after paying,
and the resulting ticket lands on the platform.

Two gates guard submission, and they are different questions. The **role**
(`isDesigner`) says this is a designer account — necessary because *anyone* may
save a block for their own reuse. The **plan** (`canSellTemplates`, whose name
predates blocks) says their subscription includes selling.

### 4g. Lapse → grace → read-only → recovery
1. `currentPeriodEnd` passes. The next entitlement read flips the subscription to
   `expired` and stamps `seatGraceUntil = +14 days` and `seatGraceSeats = <the
   lapsed allowance>` on the team.
2. During grace everyone still writes; `/billing` shows a dated banner.
3. After grace, `getWritableTeamIds` drops the team for members beyond the seat
   count. They keep **reading** everything.
4. Buying seats or restoring the plan makes them writable again immediately —
   **no membership row is ever removed**, so nothing has to be re-added.

---

## 5. Invariants

Rules that must not break, and the single place each is enforced.

| Invariant | Enforced by |
|---|---|
| One live subscription per team | unique `subscriptions.activeKey` (DB) |
| One open order per team, across all types | `findOpenOrder` (`Orders/open-order.ts`) |
| **Only `→ paid` grants anything** | `provisionOnPaid` — the single provisioning path |
| One answer to "what may this team do" | `resolveTeamEntitlements` (`utils/entitlements.ts`) |
| One answer to "may this team use this template" | `resolveTemplateAccess` (`utils/template-access.ts`) |
| One duplicate-licence guard | unique `licenses.licenseKey` |
| One team per `team_create` order | unique `teams.originOrder` (DB) |
| **A shared team exists only if it was paid for** | `canCreateTeam` (closed) + `provisionTeam` (the only opener) |
| **A personal space holds only an individual plan, a shared team only a team plan** | `planSpaceMismatch`, called from both plan branches of `order-request.ts`, `provisionSubscription` and `assertPlanFitsSpace` |
| A team plan always grants more than one seat | `validate` on `plans.kind` |
| One pending join request per person per team | unique `team-join-requests.requestKey` |
| Prices are computed server-side, always | `order-request.ts` — the body's amount is ignored |
| A seat limit is enforced on growth **and** on access | `enforceSeatQuota` + `getWritableTeamIds` |
| A paid template's design is never served to the unentitled | field access on `templates.data` + `from-template` |

**The derived-unique-key idiom** appears five times (`personalKey`, `activeKey`,
`licenseKey`, `requestKey`, `joinCode`): a column derived in `beforeChange`, null
when the row is not in the relevant state, with a unique index. NULLs are distinct
in Postgres, so history accumulates freely while the live row stays singular. It
exists because every app-level find-or-create can be raced.

---

## 6. Money arithmetic

- **All amounts are minor units.** IDR has no circulating subunit, so
  **Rp 49.000 is stored as `4_900_000`**. Misreading this is a 100× error.
  Display goes through `formatPrice` (`apps/web/components/constants.ts`), which is
  the only place that divides for *rendering*. One form converts in both
  directions — the designer's price input in
  `components/pages/panel/marketplace-listing-card.tsx` shows and accepts whole
  rupiah, because nobody types `2500000` for Rp 25.000. That is the one file to
  check first if a price ever looks 100× wrong.
- **Revenue split** (`splitRevenue`, `Orders/statuses.ts`): the platform fee is
  rounded and the seller's net is derived, so the two always sum back to the gross
  and the platform never keeps a stray cent. Default cut is 30%
  (`DEFAULT_PLATFORM_SHARE_PERCENT`), overridable per listing by an admin.
- **Seat total** = `subscriptions.seats ?? plan.features.seats`, then
  `max(that, grace allowance)` while a grace window runs. The grace comparison is a
  maximum, never a replacement, so a stale stamp can only ever be too generous.
- **Term length** comes from `INTERVAL_MONTHS`: `one_time` buys 12 months,
  `monthly` 1, `yearly` 12, `free` is perpetual.

---

## 7. What is deliberately not built

Each of these is a real gap with a known seam. Stated because a business-process
document that implies more than exists is worse than none.

**No payment gateway.** `POST /orders/request` and the `→ paid` transition are the
two seams. Integrating one means calling the second from a webhook instead of an
admin button.

**`included` templates earn nothing while the launch offer runs — by choice.**
The seeded Free plan grants `marketplaceAccess` for the v1 launch, so plan-gated
templates are effectively free to every account. Ending the offer is one operator
edit of the live Free plan row (plus the two coupled copy sites — the marketplace
detail's `included` line and the `/pricing` bullet). The offer changes no
invariant: prices are still computed server-side, only `→ paid` still grants, and
usage attribution still lands in `template-usages`.
→ [ADR 0049](../decisions/0049-launch-free-access-through-the-default-plan.md)

**Nothing recurs.** A term lapses; it never auto-renews. Consequently:
> **A monthly term is twelve of these a year.** Both business tiers are now sold
> monthly as well as yearly (§4a), and a monthly row provisions exactly one month —
> so a monthly customer must transfer twelve times and an operator must confirm
> twelve times, with nothing reminding either of them and lazy expiry dropping the
> team to the free tier on the first miss. This is why yearly is priced at ten
> months and why `/pricing` states on the card that a monthly plan does not renew
> on its own. → [ADR 0021](../decisions/0021-monthly-terms-on-manual-billing.md)
> **Purchased seats are not re-charged each period.** They live on the
> subscription row and survive renewal and plan changes. A team that buys five
> seats keeps them for as long as the subscription exists, paying only the plan
> price at each renewal. They *are* lost if the subscription lapses entirely and a
> new one is created later. **This is the largest open pricing question** — it is
> current behaviour, not a considered decision.

**Refunding reverses nothing.** Marking an order refunded does not cancel a
subscription, remove seats, or revoke a licence. Deliberate: withdrawing seats can
lock a colleague out mid-edit, and revoking a template someone has already built on
is rarely what a refund means. An operator undoes it explicitly.

**In-app notifications only; nothing is emailed.** There is still no mail
transport in the repository (`nodemailer`, `@payloadcms/email*` — zero hits), so
`utils/notify-email.ts` is a typed no-op and the per-user toggle records a
preference rather than enabling delivery. What that leaves:
- Operators **are** told in-app the moment an order arrives, and buyers when it is
  settled — but only while somebody is signed in and looking. Nothing pages anyone.
- A join request's outcome now reaches the requester in-app.
- **Nobody is warned before a term ends.** A dated warning has to fire when nobody
  is necessarily looking, which needs a scheduler rather than a channel, so the
  14-day seat grace is still carried by in-app banners alone. This remains the most
  acute gap.

**No payouts — and per-item sales are closed because of it.** `/studio/earnings`
is a report, not a wallet, and it says so on the page. Royalties for plan-included
uses are **counted, not priced**: there is no per-use rate anywhere.

Since nothing sends money out, the one stream that would create a debt at the
moment of purchase is switched off. `paidItemsEnabled()`
(`apps/api/src/marketplace/paid-items.ts`) reads `MARKETPLACE_PAID_ITEMS`, which
defaults to **off**, and two write paths consult it:

| Path | Closed behaviour |
|---|---|
| `PATCH /<templates\|blocks\|block-packs>/listing/:id` | 400 on setting `model: 'exclusive'`, and on submitting or listing a row that already carries it |
| `POST /orders/request` (`template_purchase`, `block_purchase`, `block_pack_purchase`) | 400, via the first clause of `purchaseProblem()` |

What is **not** gated, deliberately: `LISTING_MODELS` still has three members and
`resolveTemplateAccess` / `resolveBlockAccess` still answer `needs_purchase` for a
legacy priced row, so closing the shop never turns a paid design into a free one.
Converting such a row to `free`/`included` and taking it down both still work —
the cleanup must not require reopening the shop to perform it.

The web app mirrors this in `MARKETPLACE_PAID_ITEMS_ENABLED`
(`apps/web/components/constants.ts`) to hide the *choice*. It hides nothing that is
already priced: the shop, the tiles and the operator queue keep rendering what the
data says. Reasoning and the reopening checklist:
[ADR 0016](../decisions/0016-per-item-sales-closed-until-payouts.md).

**No public designer profile.** `teams.publicProfile` holds the identity and
attribution is opt-in, but there is no page for it, so a designer name is text
rather than a link.

**A priced template's design is extractable from one endpoint.**
`GET /templates/public/:slug` is anonymous and returns `data`, because the public
render at `/t/[slug]` needs it. The JSON never reaches a browser (the web app calls
it server-side and emits HTML), but the endpoint is reachable. Previewing a digital
good is inherently copyable; accepted rather than fixed.

**The four limits do not behave alike after a downgrade** — and that is intended.
Invitations, templates and storage block only *growth*: content already made is the
customer's work, and locking it would be hostile. Seats additionally restrict
*access*, because a seat is an ongoing grant to another person, not a thing already
created.

**A seat purchase is blocked while any other order is open**, and vice versa —
`findOpenOrder` has no type dimension. Intended: one bank transfer at a time keeps
reconciliation unambiguous.

**Existing plans never gain new fields automatically.** `ensureSeedPlan` never
modifies an existing row, so after this change an operator must set
`seatPriceCents` on any plan that predates it — until they do, that plan simply
cannot sell seats.

The same contract governs `kind`. The migration back-fills it from
`features_seats > 1`, which is the identity transform of the rule it replaces, so
nothing a customer could do before becomes impossible after. Two things still need
an operator:

- **`studio` was retired, not renamed.** It is gone from the seed, so a fresh
  install never creates it, but a live database keeps its row — reusing the slug
  for a team tier would have presented the old Rp 149.000/mo individual designer
  plan as the new shared one. Retire it by hand:
  `UPDATE plans SET is_active = false, is_public = false WHERE slug = 'studio';`
  Its subscribers are unaffected; entitlements resolve from the subscription and
  never re-check `isActive`.
- **A grandfathered mismatch cannot renew.** Someone holding a multi-seat plan on
  a personal space keeps it, but a renewal is a *new* `subscription` order and that
  is checked. Find them before deploying, and move them to Profesional:

  ```sql
  SELECT s.id, s.team_id, t.is_personal, p.slug, p.features_seats
  FROM subscriptions s
  JOIN teams t ON t.id = s.team_id
  JOIN plans  p ON p.id = s.plan_id
  WHERE s.active_key IS NOT NULL
    AND t.is_personal = true
    AND COALESCE(p.features_seats, 1) > 1;
  ```

---

## 8. Where things live

| Concern | File |
|---|---|
| Price list, entitlement shape | `apps/api/src/collections/Plans/{index,features}.ts` |
| Entitlement resolution, quota errors, grace stamp | `apps/api/src/utils/entitlements.ts` |
| The four limits | `apps/api/src/utils/quota-hooks.ts` |
| Seat cutoff and grace maths | `apps/api/src/utils/team-seats.ts` |
| Read vs write team scope | `apps/api/src/utils/content-access.ts` |
| Orders, the one provisioning path | `apps/api/src/collections/Orders/` |
| Who may create a team (nobody but an operator) | `apps/api/src/collections/Teams/Teams.access.ts` |
| Buying a team | `create-team-dialog.tsx` → `order-request.ts` → `provisioning.ts` |
| Join links and requests | `apps/api/src/collections/Teams/endpoints/team-join.ts`, `collections/TeamJoinRequests/` |
| Marketplace terms and access | `apps/api/src/collections/Templates/{listing,listing-fields,data-access}.ts`, `utils/template-access.ts` |
| Customer billing | `apps/web/app/(auth)/(panel)/billing/`, `components/pages/panel/billing/` |
| Operator surfaces | `apps/web/app/(auth)/(panel)/admin/{orders,subscriptions,marketplace}/` |
| What is pinned by tests | `apps/api/tests/README.md` |
