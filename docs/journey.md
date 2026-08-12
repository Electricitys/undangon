# Journey — a milestone log

> What shipped, when, and the one thing worth remembering about each. Chronological and
> skimmable. For *why* a load-bearing decision is the way it is, see [`decisions/`](./decisions/);
> for what is **not** built yet, see [`ROADMAP.md`](./ROADMAP.md); for the current state at a
> glance, [`STATUS.md`](./STATUS.md).
>
> This is a running product, not a released one — entries are dated by the commit that landed
> them, not by version.

---

## 2026-06 → 2026-07 · The editor

The core asset, built first and matured over a month. GrapesJS wrapped in a custom React
provider + plugin system: one `Plugin` contract contributing GrapesJS init, an optional sidebar
panel, and an optional canvas overlay, each gated by an `environments` list. A unified
`UserEditor`, data sources, a font microservice (`apps/font-source`) with server-side preview
generation, template preview pages, and publish/unpublish.

*Worth remembering:* the plugin's `environments` list is what lets preview and production wire up
the **same** behaviour the editor shows — a block whose script never runs on the published page
is a block that only works on the canvas.

## 2026-08-04 · Shared headless renderer

Editor, preview and production were drifting; a published invitation once emitted no stylesheet
at all. Collapsed onto one `renderProjectData` + one server helper behind all four public routes,
so surfaces differ only by `data-env`, never by missing plugins or CSS.
→ [ADR 0005](./decisions/0005-shared-headless-renderer.md) ·
[`refactors/editor-render-consistency.md`](./refactors/editor-render-consistency.md)

## 2026-08-05 · Auth hardening + "everything is a team"

Cookie-first sessions (HttpOnly `payload-token`, proactive + focus refresh, in-place re-login),
SSR-as-user, and a tight CORS/CSRF allowlist. Content moved onto a team-membership access model
in which a personal space is just a `team` flagged `isPersonal`, auto-provisioned on signup — so
one access rule covers solo and shared use.
→ [ADR 0001](./decisions/0001-everything-is-a-team.md) · [`auth/README.md`](./auth/README.md)

## 2026-08-06 · Content fields — the designer ↔ customer contract

A designer declares the fields a customer must supply; the customer fills a plain form; the
values render into the page. All hung off one reserved `content` data source, so every binding
path is deterministic and copy-on-use carries the schema for free.
→ [ADR 0006](./decisions/0006-content-fields-reserved-source.md) ·
[`features/content-fields.md`](./features/content-fields.md)

## 2026-08-07 · Assets, invitation state, legal surface

Three asset scopes (own / team / platform library) that fall out of *which team* an asset
belongs to rather than a stored flag; invitation publish-state separated from editor saves (a
zod schema once silently dropped `data.state` and made publishing a no-op); and nine public
legal documents generated from one registry (`documents.ts`), UU PDP-first and GDPR-structured.

## 2026-08-08 · Billing — plans, subscriptions, orders

Manually operated by design: no gateway, nothing recurring. A typed `features` group is the
enforced contract; `orders` is the ledger and `pending → paid` is the single act that grants
anything; `subscriptions` carries one live row per team via a unique `activeKey`.
→ [ADR 0003](./decisions/0003-one-ledger-manual-billing.md) ·
[`business/monetization.md`](./business/monetization.md)

## 2026-08-09 · Marketplace, seats, and the event features

A dense week. The designer **marketplace** (listing lifecycle, three sale models behind one
entitlement check, purchase → licence), with copy-on-use moved **server-side** into
`POST /invitations/from-template` so a paid design cannot be lifted client-side. **Team seats**
as a per-seat add-on with a share-link join flow and a 14-day grace that drops members to
read-only rather than removing them. Team creation closed to operators only. And **guests / RSVP /
QR check-in** — a per-guest capability code, a reserved `guest` data source, a `wa.me` composer,
and an account-free usher link, all with no external gateway.
→ [`features/rsvp-guests.md`](./features/rsvp-guests.md)

## 2026-08-09 → 08-10 · Wishes, digital gift, block marketplace, block locking

The public **wishes wall** (*Ucapan & Doa*) — the first anonymous write with no capability in
front of it, so the rate limiter *is* the control. **Digital gift** (*Kado Digital*) as two
component types with no new data anywhere. The **block marketplace** — a second sellable unit,
bought inside the canvas, with a pack licence resolved live. And **block locking**, so a block
behaves like one thing a customer cannot accidentally dismantle.
→ [ADR 0007](./decisions/0007-block-fragments-no-html-strings.md) ·
[`features/block-marketplace.md`](./features/block-marketplace.md) ·
[`features/guestbook-wishes.md`](./features/guestbook-wishes.md) ·
[`features/digital-gift.md`](./features/digital-gift.md) ·
[`features/block-locking.md`](./features/block-locking.md)

## 2026-08-11 · AI template generator

`EDITOR_SPEC` (the contract handed to a model) plus a four-stage pipeline: design tokens → section
plan (both enforced by structured outputs) → per-section markup with a repair loop → deterministic
assembly and a gauntlet ending in a headless render. Runs on either an API key or the operator's
`claude` CLI; a real brief produced an AA palette, a shippable running order and 9/9 sections for
$0.65. `--persist` writes a private, unreviewed platform template.
→ [`features/ai-template-generator.md`](./features/ai-template-generator.md) ·
[`features/editor-spec.md`](./features/editor-spec.md)

## 2026-08-12 · Plan kinds, and a privilege-escalation fix

Plans typed **individual vs team** and enforced per space kind, with six seeded tiers in two
pricing columns; selling stays on an individual tier so a solo designer need not buy colleagues.
Then, found while rebuilding the user screens: `users` had no `update`/`delete` access rule, so
any customer could PATCH themselves to `admin` or take over another account — closed with a
matched pair of collection rules plus a field-lock on `roles`, and a regression spec that fails
without the fix.
→ [ADR 0004](./decisions/0004-plans-individual-vs-team.md)

## 2026-08-12 · In-app notifications, and an honest half-built email channel

The product could not tell anyone that anything had happened: an order request sat unseen until an
operator opened `/admin/orders`. Now a `notifications` collection, one `notify()` seam and five
triggers put an unread badge in a shared `PanelHeader` — extracted from the same header markup that
had been copy-pasted seven times, which is why there had been nowhere to put it. Email is
deliberately **partial**: a typed no-op whose return type is the literal `{ sent: false }`, a stored
preference `notify()` genuinely reads, and no per-row delivery column anywhere, so nothing can claim
a send. Two designs were built and thrown away on the way — event rows plus read receipts (Payload's
`Where` has no anti-join) and an in-transaction write (which deadlocked against the `teams` FK).
Three dead menu items in `nav-user.tsx` and a no-op submit button on `/settings` went with it.
→ [ADR 0008](./decisions/0008-notifications-per-recipient-out-of-transaction.md)

## 2026-08-12 · Storage quota: the gate held on upload but not on replacement

The per-team storage quota turned out to be **already built** — the `STATUS.md` row calling it
unbuilt was stale — but `enforceStorageQuota` returned early on anything that was not a `create`,
and Payload lets an upload collection swap its file on a `PATCH`. So a customer just under their
allowance could replace a 5 KB file with a 3 MB one and land arbitrarily past it, with `/billing`
then reporting the overage as fact. Closed, with the two assertions that pin both directions: a
replacement past the cap is refused, and an `alt` rename at the cap still works. Also measured and
recorded what the meter does *not* count — derived image variants and `media-thumbnails`, together
2.1× the metered bytes on the dev library — as a pricing decision rather than a bug.
→ [RISKS: storage-understates-disk](./RISKS.md#storage-understates-disk)
