# Roadmap

> Forward-only. What is **not** built yet, in rough priority order. Once something ships it
> leaves this file for [`journey.md`](./journey.md) and flips to Built in
> [`STATUS.md`](./STATUS.md) — so this document only ever describes the future.

Two standing constraints shape everything below:

- **No scheduler / jobs infrastructure.** Anything needing "sweep on a timer" (retention,
  renewal notices, lapsed-subscription cleanup) needs this first, or has to run lazily on read.
- **No email adapter.** There is no way to send a message to a user from the codebase at all.
  Several items below silently depend on this.

---

## Now — the near edge

### AI template seeding — finish the loop

The four-stage generator is built and runs (see [`journey.md`](./journey.md) and
[`features/ai-template-generator.md`](./features/ai-template-generator.md)). What remains to make
it an operator tool rather than a CLI experiment:

- **Close the `assertNoHtmlStrings` create-path gap.** The HTML-string guard is on the *update*
  endpoints for templates and blocks but not on plain collection *create*, so an authenticated
  caller can still plant an unrenderable tree. A collection-level `beforeChange` on templates,
  blocks and invitations closes it. This is the top functional gap the generator exposed.
- **A thumbnail for persisted templates.** A generated template has no `coverAsset`/`thumbnailAsset`,
  so it renders an empty card anywhere the catalog shows one. First thing to hit once one is published.
- **A repair loop for stage ①.** Sections repair themselves; a failing palette only reports and
  exits. The contrast messages are already written to be handed back to a model — but the palette
  has passed AA unprompted on every real run, so this is hardening against an unobserved failure.
- **Chat refinement**, then **the operator UI** — the things that make it a product rather than a
  one-shot. Cheap by construction: a token edit needs no generation, a section swap regenerates one
  section, because tokens are centralised and sections are independent.
- **Provenance on persist** stays as specified: `private` first, owned by the platform space,
  labelled a platform template, human review before publish, obviously-fictional placeholder names.

### Per-team storage quota

Probably the better near-term monetization lever than premium clip-art, and cheaper:
`media.filesize` is already stored, so a `beforeChange` that sums a team's usage against
`plans.features` is most of the work. Easier to sell than a stock library.

---

## Next — needs a foundation first

### Payouts and per-use royalty pricing

`/studio/earnings` is a **report**, not a wallet: it states what was sold and owed, and says
plainly there is no balance to withdraw. Nothing computes a royalty for a plan-`included` use —
those are counted, not valued. Before onboarding designers who expect income, decide the royalty
basis and who runs the payout, or the honest report becomes an unkept promise.

### Notifications

There is **no alert when an order arrives** — a request sits unseen until an operator looks at
`/admin/orders`, and nothing emails a customer before a term ends. This blocks manual billing
from being genuinely load-bearing. Needs the email adapter (or a webhook/push channel) that the
codebase does not yet have.

### Public designer profile

The split is enforced (guards, nav, editor surfaces) but `designer` is a role flag, not an
identity: no profile, no portfolio, no payout details. `teams.publicProfile` holds the identity;
there is no `/designers/[slug]` page, so a listing's attribution is a name rather than a link. A
marketplace needs all three.

### Repeatable content fields → photo galleries

The current binding is scalar-only. Repeatable fields (a gallery, an agenda) need a GrapesJS
data-collection repeater. Most-requested shape. Note the distinction that already caught this
once: N of a *record* needs the repeater; N of a *component* (gift accounts) does not, and shipped
without it.

---

## Later — sequenced deliberately

### Payment gateway

Deliberately absent, not forgotten. `POST /orders/request` and the `→ paid` transition are
already the two seams: integrating a gateway means calling the second from a webhook instead of an
admin button. Recurring billing would additionally need renewal notices and dunning — neither
exists, because nothing currently renews.

### Premium vs. free platform assets

Tier the asset library so paid plans unlock premium packs. **After** subscriptions and quota — a
premium flag means nothing without an entitlement to check it against. Then additive rather than a
rewrite: a `tier` field on `media` (admin-writable, mirroring `scope`), an entitlement from
`team → plan.features`, and **license-on-use** copying a premium asset into the team's own media so
published pages need no per-request gate. The file route already receives `isReadingStaticFile`,
which is the hook.

### ISO/IEC 27001 + 27701 alignment

The public legal surface now *promises* controls — retention windows, 3×24h breach notice,
sub-processor notice, DSAR response times — that are currently prose rather than process. In
priority order: an incident-response plan (largest gap under UU PDP Art. 46), a tested backup
restore, a records-of-processing inventory, then MFA, an admin audit log, dependency/secret
scanning in CI, and retention enforcement in code. Certification is explicitly *not* the near-term
goal — alignment is. **Standing rule: never let a public page promise a control that does not
exist.** → [`compliance/iso-27001-27701-roadmap.md`](./compliance/iso-27001-27701-roadmap.md)
