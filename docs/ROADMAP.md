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
- **A thumbnail for persisted templates.** Still open, and now the *only* place this gap remains:
  every other route to a template, block or pack either snapshots the canvas on save or offers a
  cover picker, but the generator writes its template without opening an editor — so it has neither
  `coverAsset` nor `thumbnailAsset` and renders an empty card wherever the catalog shows one. A
  person can set a cover by hand on `/templates/edit/[id]`; generating one needs a headless render,
  which is the piece nothing else in the repo has. First thing to hit once one is published.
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

### Self-hosted video — shipped at a hard cap, and the reasons it was refused still bite

Video **is** uploadable now, capped at 10 MB per file, with no transcode — see
[ADR 0025](./decisions/0025-self-hosted-video-is-allowed-at-a-hard-cap.md) for which of the original
objections the cap answers and which it merely shrinks. The two that still bite are recorded as
risks rather than as roadmap items, because they are properties of the current infrastructure and
not work anybody is scheduled to do:

- **No CDN and no object storage.** Media is still local disk on the API container, so 100 guests ×
  10 MB is 1 GB of egress from one box per invitation.
  → [RISKS: video-egress-from-local-disk](./RISKS.md#video-egress-from-local-disk)
- **The plan storage limits were sized for images**, and now meter files an order of magnitude
  larger. → [RISKS: storage-limits-were-sized-for-images](./RISKS.md#storage-limits-were-sized-for-images)

What would still have to land before the cap could be raised meaningfully: **object storage**, a
**job queue** (there is no server-side transcode and nowhere to run one), and a **decision on plan
storage and pricing**. Until then, anything longer than a few seconds is delivered by embed — see
[`STATUS.md`](./STATUS.md).

---

## Next — needs a foundation first

### Payouts and per-use royalty pricing

`/studio/earnings` is a **report**, not a wallet: it states what was sold and owed, and says
plainly there is no balance to withdraw. Nothing computes a royalty for a plan-`included` use —
those are counted, not valued. Before onboarding designers who expect income, decide the royalty
basis and who runs the payout, or the honest report becomes an unkept promise.

**This item now also owns reopening per-item sales.** `exclusive` is refused on both write paths
behind `MARKETPLACE_PAID_ITEMS` (default off) precisely because a completed sale would create a
debt nothing can settle — [ADR 0016](./decisions/0016-per-item-sales-closed-until-payouts.md).
Flipping it back on is one env var per app plus a web rebuild, but it is **not** only a flag:
the same change has to restore the copy that was written down to match the closed state — step 4
of `components/pages/welcome/for-designers.tsx`, the `included` line in `MODEL_COPY`, and the
*"Daftarkan template & blok"* plan labels in `seeds/plans.ts` (plus the live rows in Payload
admin, since `ensureSeedPlan` never modifies an existing plan).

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

---

## Later — sequenced deliberately

### Payment gateway

Deliberately absent, not forgotten. `POST /orders/request` and the `→ paid` transition are
already the two seams: integrating a gateway means calling the second from a webhook instead of an
admin button. Recurring billing would additionally need renewal notices and dunning — neither
exists, because nothing currently renews.

### Positioning anchors — the other half of designer mode

Designer mode ships free dragging with **percentage offsets against a proportional frame**
([ADR 0027](./decisions/0027-free-drag-is-a-gesture-not-a-component-property.md)). That is the cheap
half of what Figma calls *constraints* and Wix Studio calls *docking*, and it covers the common case:
a frame that scales, holding children that keep their relative places.

What it does not cover is an element that should stay a fixed distance from the **right** or
**bottom** edge, or stretch between two edges, or hold its size while its frame grows. That is the
per-axis constraint, and the structure is a closed five-way choice per axis compiled to plain CSS —
`left` + `width`, `right` + `width`, `left` + `right` (width auto), centred, or both as percentages.
No layout engine, no solver.

Three things make it a separate change rather than a follow-up commit:

- **The vertical axis is the hard one.** A Figma frame has a fixed height; an invitation section's
  height comes from its content. The `aspect-ratio` the *Free position* action writes is what makes a
  vertical percentage meaningful today, and a `scale` constraint needs that height to be resolvable
  by construction rather than by luck.
- **Centring cannot use `transform`.** Every animation preset's keyframes end at `transform: none`
  with `animation-fill-mode: both`, so an animated centred element would sit half its own width off
  centre — forever, not just during the entrance. And `transform` is a designer-facing field in the
  Extra sector, so the two would overwrite each other in the same `#id` rule. Use
  `left: 0; right: 0; margin-inline: auto`. This is settled; it is written down so it is not
  rediscovered.
- **It stores something.** Today the feature has no vocabulary at all — a frame is
  `position: relative` and a free element is `position: absolute`, both ordinary CSS. A constraint is
  authorial intent that CSS cannot round-trip (`left: 40%` does not say whether the designer meant
  "40% from the left" or "scale with the frame"), so it needs an attribute, which needs its own ADR
  and the `decodeFrameOpts` "never throws, never returns a partial" discipline if anything on the
  render path reads it. Recommendation: compile to CSS at drag end and keep the attribute as the
  editor's memory only, so the published page stays pure CSS and nothing on the render path parses
  it.

Also waiting on this: multi-select drag (`tlb-move` moves `targets[targets.length - 1]` and ignores
the rest, which is why a multiple selection is refused outright today), arrow-key nudging,
align/distribute, and guide **lines** — GrapesJS computes the snap targets and shows the distance
labels, but only draws the lines under an undocumented `debug` flag that leaks DOM into the global
tools element.

### Animation, phase 2

Two items, both deliberately deferred out of the shipped system and both prompt-ready. The
constraint they share is [ADR 0015](./decisions/0015-animation-is-attributes-and-one-stylesheet.md):
the preset taxonomy is *closed*, which is what lets `buildAnimationCss` emit only what a page uses
and what makes the drift test in `animation-css.test.ts` meaningful. Both of these strain it, in
different places. Deep dive: [`features/animation.md`](./features/animation.md).

#### a. The animation editor — adjusting a preset into something of your own

Today a designer picks a preset and turns six dials. What they cannot do is *author* motion: change
the shape of the curve, hold a value, or build a two-stage entrance. That was the "(planned)" half
of the original ask and it is the natural next step, because everything else about the panel is
already there.

Scoped smallest-first, each stage shippable alone:

1. **A curve editor.** Replace the four named easings with an optional bezier handle UI (the four
   stay as presets). `--ain-e` already carries a raw `cubic-bezier(…)` string, so this is a panel
   change plus one extra opt key — no CSS, no runtime, no schema.
2. **Copy / paste motion between elements.** `readAnimation` + `writeAnimation` already round-trip
   the whole config; this is a clipboard and two toolbar buttons. Cheapest useful thing here.
3. **Named custom presets.** A designer's tuned configuration, saved and reusable. Still no new
   keyframes — a "preset" at this level is a `SlotConfig`, so it can live beside saved blocks and
   would be sellable on the same rails.
4. **Custom keyframes** — the one that actually breaks the model. A designer-authored `@keyframes`
   cannot be emitted by `buildAnimationCss`, because that function only knows the closed table. It
   would have to be stored per project (inside `data.styles`, which already carries `atRuleType` and
   is the only open seam) and emitted alongside. Expect to give up: the "only used presets ship"
   guarantee, the drift test as written, and the ability to validate a project's motion at all.
   **Do not start here.** Do 1–3 first and see whether anyone still wants it.

The panel is `components/Editor/components/AnimationManager/`; the vocabulary all stages extend is
`animation/vocabulary.ts`. Stage 4 needs its own ADR superseding the relevant half of 0015.

#### b. Scroll-linked motion (parallax / scrub)

The shipped system is trigger-fired: something enters view, the animation plays once.
Scroll-*linked* motion — progress tied to scroll position — is a different runtime, not a new
preset. **Not to be confused with the Scroll snap block, which shipped 2026-08-16**: that is how a
page is *traversed* (pure CSS, no runtime at all), this is how an element *moves as you traverse
it*. They compose, with one caveat already recorded in [`RISKS.md`](./RISKS.md#anim-in-nested-scroller):
a `view`-triggered element inside a snap carousel the guest never reaches stays invisible. `animation-timeline: view()` covers modern Chromium and Firefox; Safari needs a
`requestAnimationFrame` fallback running on every scroll frame, which is exactly the work a
mid-range Android cannot afford. It also needs a performance budget of its own, because the
existing one assumes an animation *ends* — a scrubbed element is live for the whole page.

It fits the existing shape otherwise: a fourth trigger value (`scrub`), its own base rule, and a
runtime branch that either sets `animation-timeline` or drives progress by hand. The safety
property is unchanged and non-negotiable — a scrubbed element must still be visible when the
runtime never runs.

**After** the current system has been in front of real invitations for a while. Its own ADR.

#### The smaller adjacent item

Teach `EDITOR_SPEC` (`packages/editor/src/spec/`) the `data-anim-*` vocabulary, so the AI generator
can emit motion at all — today it cannot, and a generated template lands completely still. This is
independent of both items above and much cheaper than either.

### Lottie, phase 2

The block ships curated and playback-only ([ADR 0019](./decisions/0019-lottie-is-a-curated-asset-and-a-light-player.md),
deep dive [`features/lottie.md`](./features/lottie.md)). Three follow-ons, cheapest first:

1. **Open upload to customers and designers.** Literally one condition in `normalizeLottieUpload`.
   Worth doing once the parser has met real-world exports rather than fixtures, and worth pairing
   with a per-plan cap — an animation counts against storage like any other asset, but a page full
   of them is a main-thread cost the storage meter does not see.
2. **A poster frame scrubber** in the asset edit dialog. Today the still is the midpoint frame,
   which is a defensible default and occasionally the wrong one.
3. **The animation editor** — a *separate* surface from the invitation editor, running the full
   `lottie-web` build as an ordinary npm import into a panel bundle. It must never put that build
   on the invitation runtime path: the whole reason the vendored player is the light build is that
   it cannot evaluate expressions out of an uploaded file.

Genuinely refused for now: recolouring a Lottie from the design's palette (it means rewriting colour
arrays inside the document, and belongs with item 3), and scroll-scrubbed playback (deferred for CSS
animation above for the same reasons, and it needs one ADR covering both).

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
