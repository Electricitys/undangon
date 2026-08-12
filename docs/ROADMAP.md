# Roadmap

> Forward-only. What is **not** built yet, in rough priority order. Once something ships it
> leaves this file for [`journey.md`](./journey.md) and flips to Built in
> [`STATUS.md`](./STATUS.md) — so this document only ever describes the future.

Two standing constraints shape everything below:

- **No scheduler / jobs infrastructure.** Anything needing "sweep on a timer" (retention,
  renewal notices, lapsed-subscription cleanup) needs this first, or has to run lazily on read.
- **No mail transport.** There is still no way to send a *message* to a user from the codebase.
  In-app notifications now exist, so several items below no longer depend on this — but anything
  that has to reach somebody who is not signed in still does.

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

### Decide what the storage quota actually charges for

The quota itself **ships** — `enforceStorageQuota` gates both upload and file replacement, and
`teamUsage` feeds the same numbers to the meter on `/billing`. What is undecided is the *basis*: it
sums `media.filesize`, the uploaded original only, while the platform also pays for the
`thumbnail`/`card`/`tablet` variant of every image and for the `media-thumbnails` snapshots, which
carry no team at all. On the dev library that was **2.1×** the metered bytes.

Widening the sum is not a bug fix — it would retroactively push teams past limits they are currently
inside — so it needs a decision and, if the basis changes, a matching move of the published limits.
→ [RISKS: storage-understates-disk](./RISKS.md#storage-understates-disk)

### Self-hosted video — deliberately not built

Asked for as "compress video to WebM before upload, cap it at 100 MB". It is **not** built, and the
reasons are worth keeping because they are all still true:

- **The plan economics do not allow it.** The Free tier is `storageMb: 50`, advertised as *"50 MB
  penyimpanan aset"* — one 100 MB file is twice the entire allowance. The cheapest paid tier
  (Personal, Rp 49.000, 1 GB) holds ten.
- **There is no CDN and no object storage.** Media is local disk on the API container
  (`staticDir: 'media'`, bind-mounted). Every guest would stream the whole file from that one box —
  100 guests × 100 MB is 10 GB of egress per invitation.
- **Client-side WebM transcoding does not work on the target devices.** `ffmpeg.wasm` is a 25–30 MB
  download whose threaded build needs `SharedArrayBuffer`, which needs `COOP`/`COEP` headers — and
  those would break every cross-origin subresource without a CORP header, including the
  `apps/font-source` service that published invitations depend on. WebCodecs needs a demuxer *and* a
  muxer bolted on with uneven mid-range Android support; `MediaRecorder` takes at least the video's
  own runtime with the tab foregrounded.
- **A server-side transcode has nowhere to run** — no queue, no scheduler, no worker (the standing
  constraint at the top of this file), so it would block a request for minutes.

Three things would have to land first: **object storage**, a **job queue**, and a **decision on plan
storage and pricing**. Until then, video is delivered by embed — see [`STATUS.md`](./STATUS.md).

---

## Next — needs a foundation first

### Payouts and per-use royalty pricing

`/studio/earnings` is a **report**, not a wallet: it states what was sold and owed, and says
plainly there is no balance to withdraw. Nothing computes a royalty for a plan-`included` use —
those are counted, not valued. Before onboarding designers who expect income, decide the royalty
basis and who runs the payout, or the honest report becomes an unkept promise.

### Notifications — the two halves that are left

In-app notifications ship (see [`STATUS.md`](./STATUS.md) and
[ADR 0008](./decisions/0008-notifications-per-recipient-out-of-transaction.md)): an operator is now
told in-app the moment an order arrives, and a buyer is told when it is settled. Two things remain,
and they have **different** blockers — which is worth stating, because both used to be filed under
"needs the email adapter" and only one of them does:

- **Reaching somebody who is not signed in.** The bell only works for a person looking at it;
  nothing pages or emails anyone, so the order queue still needs an operator logged in. This needs
  a **mail transport** (plus a sending domain, DKIM, bounce handling), or a push/webhook channel.
  The seam is one function — `utils/notify-email.ts`, which today is a typed no-op — and the
  per-user preference is already stored and read. Marketing email needs a *separate* consent flag;
  see the ADR.
- **RSVP, wishes, and term expiry.** These need a **scheduler**, not email. One notification per
  RSVP would write 300 × N rows for a 300-guest event and produce a bell nobody reads, so what they
  want is a digest — and "sweep on a timer" is the standing constraint above. Term-expiry and
  renewal notices are the same shape.

Also unbuilt: retention. Nothing prunes notification rows, and they quote order numbers and amounts
— see [RISKS: notification-retention](./RISKS.md#notification-retention).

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
