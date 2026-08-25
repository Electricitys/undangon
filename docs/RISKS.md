# Risks & things to address before scaling

> The pre-scaling register: known gaps, traps this codebase already fell into, and decisions
> recorded so the next person does not rediscover them the hard way. Grouped by area. Ops-flavoured
> items also appear as steps in [`ops/deploy-checklist.md`](./ops/deploy-checklist.md).
>
> Reconciled against the code on 2026-08-12. Items that were open in the old `PROJECT_BRIEF.md §10`
> and have since been fixed (e.g. `users` update/delete access, closed in `e80c2d3`) have been
> removed rather than carried forward.

---

## Security

### `keys` has no access control — the top item {#keys-access}

`keys` declares no `access` rules, so Payload's default (`Boolean(user)`) applies and **any
authenticated user can read and mutate every row, including other users' API-key records.** This
is the last of the missing-access-control set (`media`, `tags`, the billing collections and
`users` are now all scoped) and the worst still open. Fix is the same small `access.ts` per
collection the others got. Do this before any multi-user exposure.

### Rotate the on-disk secrets before any public deploy {#secrets}

`apps/web/.env` and `apps/api/.env.local` are correctly untracked, but the live-looking
`SERVER_API_KEY` / `PAYLOAD_SECRET` values in them have been exposed in terminals and logs.

### A published `href` is allowlisted in exactly one place {#href-allowlist}

`plugins/Link`'s `safeHref` is the only thing between a stored `href` and a guest's browser, and it
runs in **one** function — the `link` type's `getAttrToHTML`, which is what `getHtml()` reads. That is
the right place ([ADR 0032](./decisions/0032-a-link-is-a-wrapper-and-its-href-is-a-content-field.md)
argues why: the value can arrive from a bound content field, an imported project or the generator,
none of which pass through the trait input). It is also a single point of failure with three ways to
go quiet:

- **The plugin has to be in `UNDANGON_RUNTIME_PLUGINS`.** Drop it to editor-only and every published
  page emits its raw `href` — including `javascript:`. Nothing fails loudly.
  `render/link-href.test.ts` pins the sanitiser through the real `renderProjectData` path *given the
  plugin*, so the behaviour is covered; the **membership** is not, because `apps/web` has no unit
  runner (only Playwright), so `runtime-plugins.ts` cannot be asserted from a test today.
- **Only the `link` type is covered**, and ⚠️ **the obvious fix does not work.** Widening the check to
  `tagName === "a"` cannot be done from inside `addType("link", …)`, because the three plain anchors
  that actually ship — the Agenda's *Tambah ke kalender*, the Share block's WhatsApp link, the
  Location block's *Petunjuk arah* — are `type: "text"` with `tagName: "a"` and never enter that
  model at all. None is exploitable today (each computes its `href` client-side and ships none), but
  the shape is ordinary rather than hypothetical. A real fix needs a render-path seam that inspects
  `tagName` regardless of type — the `addType("text")` pattern `plugins/ValueFormat` establishes, or
  a post-`getHtml` sweep. Note the *parse* path is not the hole: `ComponentLink.isComponent` types
  any `<a>` DOMParser produces, so the exposure is hand-authored or generator-produced project JSON.
- **A backslash used to be a bypass — now closed.** WHATWG URL treats `\` as `/` for special
  schemes, so `/\evil.example` resolved to `https://evil.example` past a `//`-only check, and
  `\\evil.example` slipped through the *scheme-less* allowance because it contains no colon. Both
  are refused now, and `link.test.ts` pins them. The same pass fixed the mirror fault: a scheme was
  detected with `includes(":")`, which refused an ordinary `rsvp?time=10:00` — and refusing means
  *dropping the attribute*, so the link vanished rather than visibly failing.
- **It does not cover other attributes that take a URL.** `src`, `action`, `formaction`, `poster` and
  the `on*` handlers are untouched here. `parser.optionsHtml.allowScripts` is `true`
  (`constants/default-options.ts`), so an imported document is trusted by design — the assumption is
  that project data is authored by the space's own designers, not submitted by guests.

The remaining mitigations are cheap: widen the check to `tagName === "a"` rather than
`type === "link"`, and give `apps/web` a unit runner so the plugin list can be asserted at all.

### Set `ALLOWED_ORIGINS` per environment {#allowed-origins}

CORS + CSRF are an allowlist (was `cors: '*'`), and that list is **empty by default in
production**. Deliberate, but it must be configured wherever cross-origin credentialed calls are
expected.

---

### TLS and API isolation are now the host's job, unverifiable from here {#host-ingress}

Cloudflare moved out of the compose stack, so two controls that public pages promise are enforced by
configuration this repository cannot see:

- **Encryption in transit.** `security/page.tsx`, `privacy-policy`, `cookie-policy` and the DPA's
  Art. 32 summary all state it. The session cookie is `Secure`, so plain HTTP breaks login as well
  as making those statements false.
- **Only `web` is routed.** `security/page.tsx` states browser requests reach the API through the web
  app's own origin, which is what makes the session cookie first-party.

Both are on [deploy-checklist.md](./ops/deploy-checklist.md). A `0.0.0.0` binding would also be
internet-facing despite `ufw` reporting deny-all-inbound, because Docker bypasses `ufw`.
→ [ADR 0051](./decisions/0051-the-tunnel-moves-to-the-host-and-one-prefixed-env-file-configures-everything.md)

### `.env` now lives in the checkout, where `git clean` deletes it {#env-in-checkout}

Every secret is in one `.env` beside the compose files. It is gitignored, so `git clean -xdf` removes
it — the previous `/etc/undangon/` location survived that. `ops/deploy.sh` treats a missing `.env` as
fatal rather than continuing on defaults, and `.dockerignore` keeps it out of image layers, but the
only real mitigation is a copy kept off the box.

### `PAYLOAD_TOKEN_KEY` is always the default in the browser {#payload-token-key-browser}

`apps/web/components/constants.ts` reads `process.env.PAYLOAD_TOKEN_KEY` in a module that client
components import. Next inlines only `NEXT_PUBLIC_*`, so in the browser this expression is always
`"payload-token"`. Harmless today because that matches Payload's own cookie name — a real bug the
moment anyone sets `WEB_PAYLOAD_TOKEN_KEY` to something else, since server-side reads would use the
new name and client-side reads would not.

### font-source serves PNG bytes labelled `image/webp`, and swallows route errors {#font-source-rough-edges}

Two pre-existing rough edges in `apps/font-source`, neither blocking:

- `generate-preview.ts` writes `<family>_preview.webp` but `canvas.toBuffer("image/png")` produces
  PNG, so `res.sendFile` sets the wrong `Content-Type`. Browsers sniff and render it, which is why it
  went unnoticed.
- `errorHandler` in `error-handler.ts` takes one argument, so Express registers it as ordinary
  middleware rather than an error handler, and its body is empty. The real four-argument
  `errorConfigure` is never wired. A request matching no route therefore hangs — which is why the
  container healthcheck targets `GET /` and not an unknown path.

## Marketplace

### A priced template's design is still lift-able from one endpoint {#priced-template-lift}

Two doors are shut — `templates.data` is field-access gated, and use goes through
`POST /invitations/from-template`. But `GET /templates/public/:slug` is anonymous and returns
`data`, because the public render at `/t/[slug]` needs it. The web app calls it server-side and
emits HTML, so the JSON never reaches a browser, yet the endpoint is reachable and a determined
caller can extract a paid design. Previewing a digital good is inherently copyable (a screenshot is
the floor) and gating it would break the shop window, so this is **accepted, not fixed**. If it
ever matters commercially, the move is a signed, short-lived preview token — not closing the render
path.

### `ON DELETE SET NULL` + `required` is a trap this codebase already fell into {#set-null-required}

Payload emits `SET NULL` for every relationship, so a *required* one makes its parent undeletable —
Postgres refuses to null a NOT NULL column and the delete fails with a raw SQL error. Six references
across billing and the marketplace were written that way, which meant a template nobody could remove
once used and a **user nobody could delete once they had one order**. Fixed by making ledger
references nullable (`20260808_141752_ledger_refs_nullable`) and pinned by a deletability test.
**Check this on any new required relationship.**

### Payouts are the last manual step, and the least visible {#payouts}

`/studio/earnings` is a report: it states what was sold and owed, and says plainly there is no
balance to withdraw. Nothing computes a royalty for a plan-included use — those are counted only.
Before onboarding designers who expect income, decide the royalty basis and who runs the payout.
→ [`ROADMAP.md`](./ROADMAP.md)

**Contained, not closed.** Per-item sales are now refused behind `MARKETPLACE_PAID_ITEMS` (default
off), so the platform can no longer take money it cannot forward
([ADR 0016](./decisions/0016-per-item-sales-closed-until-payouts.md)). That removes the debt, not
the gap: `included` uses are still recorded against designers with no rate attached, and the copy
promising otherwise had to be rewritten in three places. Reopening the shop means solving payouts
*and* restoring that copy in the same change.

### Designer identity is still thin {#designer-identity}

The split is enforced (guards, nav, editor surfaces), but `designer` is a role flag, not an
identity: no public profile, no portfolio, no payout details. A marketplace needs all three.

### The launch offer is revenue forgone until an operator remembers it {#launch-free-access}

The seeded Free plan grants `marketplaceAccess` for the v1 launch
([ADR 0049](./decisions/0049-launch-free-access-through-the-default-plan.md)), so every
`included` template is free to every account, indefinitely — nothing expires it, because there
is no scheduler and no date was promised. The risk is not the offer but its *invisibility*: the
lever is one unchecked field in Payload admin plus two copy sites, and nothing will prompt
anyone to pull it. Tracked as a Now item in [`ROADMAP.md`](./ROADMAP.md). The same edit is needed
**in reverse** on any pre-launch database (dev, staging) — `ensureSeedPlan` never updates an
existing row, so only a fresh database gets the offer from the seed.

### An onboarding draft lives in the visitor's localStorage {#start-draft-storage}

The `/start/[slug]` form parks its answers (names, dates, venues — self-entered event data)
under `undangon:start-draft:<templateId>` for up to 7 days, so they survive the register round
trip. Device-local and self-entered, so low sensitivity — but it is personal data at rest on a
shared computer, and nothing on the page says so. Cleared on successful creation and swept by
TTL; a privacy-page mention is cheap if anyone asks.

### `contentDataSource` rebuilds do not carry `__layout` {#content-layout-rebuild}

`contentDataSource(fields)` builds the reserved source from a field list, and a field list does
not know the form-layout metadata ([ADR 0050](./decisions/0050-form-layout-is-field-metadata-plus-one-reserved-layout-entry.md)).
Its two callers today (the AI assembler, category-preset seeding) have no layout to lose; a
future caller that clones an existing template through it would silently drop section
descriptions and nothing would error. Clone `data` verbatim instead — copy-on-use already does.

---

## Editor

### Tailwind reaches the published page only because the server compiles it {#tailwind-compile}

The canvas runs the Tailwind browser JIT, so every utility works there; the published page used to
carry only what Next compiled by **scanning source files**, and a class a designer typed lives in
the database, which nothing scans. `components/pages/public/tailwind-runtime.ts` now compiles the
page's own classes server-side. Three things to remember: the guard test's fixture uses classes that
appear nowhere in the repo **on purpose** — hard-code one and the test silently stops proving
anything; **`@tailwindcss/node` must stay in `serverExternalPackages`**, because Turbopack
cannot trace its native `lightningcss` binding and the failure mode is a **500 on every published
invitation**, not a build error; and **the candidate scanner and GrapesJS's serializer must agree
about escaping**. `getHtml()` runs attribute values through `escapeAttrValue`, so
`[&::-webkit-scrollbar]:hidden` serialises as `[&amp;::-webkit-scrollbar]:hidden` — not a valid
arbitrary variant, so Tailwind compiled *nothing* for it, while the canvas rendered it perfectly
because the browser un-escapes it while parsing. Every arbitrary variant a designer could type
(`[&>*]:gap-4`, `[&:hover]:scale-105`) was silently dropped from published pages until
`packages/editor/src/render/class-candidates.ts` started entity-decoding. It lives next to the
renderer whose escaping it has to match, not next to the consumer, and the decode order is
load-bearing — `&amp;` is decoded **last**, or `&amp;gt;` double-decodes to `>`.
→ [`refactors/editor-render-consistency.md`](./refactors/editor-render-consistency.md)

### A `view` animation inside a nested scroll port can stay invisible for good {#anim-in-nested-scroller}

The **Scroll snap** block is a real nested scroll port. The animation runtime's
`IntersectionObserver` handles that correctly — with `root: null` the algorithm still intersects
against every overflow-clipping ancestor, so no change was needed there. The consequence is
elsewhere: `play()` is one-shot and observer-driven, and the 3-second failsafe only covers
`start()` never running at all. So a `view`-triggered element on panel 4 of a **fixed** carousel
that the guest never swipes to stays `pending` — which means **invisible**, not merely unanimated —
indefinitely. Inside a carousel the correct trigger is `load`. Related: a `view` entrance on the
*port itself* makes every animation in every panel wait for it (`blockingAncestor`), which is
pre-existing behaviour for any animated container but surprising when the container is the whole
page.

### A loading screen holds the cover gate, so `cover` triggers wait for it {#loader-holds-the-cover-gate}

The loading screen carries `.srg-dialog` + `data-open="true"` on purpose — that is how the
animation runtime's existing gate holds `load` entrances behind the splash and releases them as it
lifts, with no change to that runtime. The side effect: on a page that has a loading screen but
**no cover block**, a `cover`-triggered animation now waits for the *splash* to lift rather than
firing immediately (previously `kick()` played it at once, because `hasCover` was false). It still
fires and nothing hangs, but the trait's name no longer describes what it waits for.

The sharper edge is shared with the cover block and is not new: an overlay that never writes
`data-open="false"` holds every gated entrance at `pending`, and `pending` is **invisible** — the
animation runtime's 3-second failsafe only covers `start()` never running, not a gate that never
opens. The loader defends against its own version of this with a ceiling timer scheduled before
the document is parsed that re-queries at fire time, so a page whose setup never ran still
dismisses. The cover block still has no ceiling timer, but it now has the two things that made the
gap reachable: it ships `data-open` in the markup rather than flipping it from a trailing script,
and a `<noscript>` reveal covers the case where its script never runs at all.

### The Layers eye toggle publishes `display: none` {#layers-visibility-publishes}

`LayerManager.setVisible` is not a view state. It writes `component.setStyle({ display: 'none' })`
with `mediaText: ''`, which under `selectorManager.componentFirst` lands as an unlayered
`#<id> { display: none }` with no media query — a real CssComposer rule, in `projectData.styles`,
emitted by `getCss({ keepUnusedStyles: true })` on the published page. **Anything hidden with the
eye and then saved is hidden on the live invitation, on every device.** It also sets a
`__prev-display` prop, which serializes too under `avoidDefaults: true`.

This is the opposite of what the Layers panel's other view states do — drill-in and reveal keep
their state in an editor-keyed `WeakMap` precisely so it cannot serialize
([ADR 0020](./decisions/0020-a-drill-in-is-a-view-lens-not-an-unlock.md)) — and the eye reads like
one of them.

It surfaced as the workaround for the unusable cover block, which is fixed; the toggle itself is not. Two things remain open: nothing warns a designer that the eye persists, and any
document already saved while something was hidden still carries the rule. Detection is a read-only
`jsonb_path_exists` over `invitations.data -> 'styles'` for `@.style.display == "none"`; the local
dev database has no affected rows, and production has not been checked.

### Legacy `(max-width: 599px)` rules are repaired at render, not in the database {#legacy-media-repair}

Until the viewports went mobile-first, GrapesJS wrote every Style Manager edit into
`@media (max-width: 599px)` — the only device reachable, since no switcher existed — so those
rules apply to nobody on a screen 600px or wider. `render/normalize-legacy-media.ts` promotes them
to base in three places: on editor load, on the public render path, and on block insert. **The
stored JSON is not touched.** A document that is reopened and saved is repaired for good; one that
is published and never reopened is repaired on every render, forever.

Two consequences worth stating. A read of `invitations.data -> 'styles'` will keep finding the old
query indefinitely, so any future audit or migration must not treat its presence as "unrepaired".
And the repair is deliberately narrow — only that exact string — so a rule in one of the other two
old device queries (`(max-width: 600px)`, `(max-width: 768px)`) is left alone. Those were
unreachable from the UI, so such a rule is hand-written or imported rather than a casualty of the
default; rewriting it would be the kind of silent change the function exists to undo. If one turns
up in production it will sort *descending* alongside the new `min-width` rules, because
`CssGenerator.sortMediaObject` only orders mobile-first when every query in the sheet is
`min-width`.

Detection is a read-only `jsonb_path_exists` over `invitations.data -> 'styles'` for
`@.mediaText == "(max-width: 599px)"`. Production has not been checked.

### A `view` animation at the very bottom of a page never arrives {#anim-view-at-document-bottom}

Same failure as the entry above — `pending` means **invisible**, not merely unanimated — reached by a
different route, and this one needs no carousel and no guest who declines to swipe.

The runtime observes with `rootMargin: "0px 0px -12% 0px"` (`packages/editor/src/animation/runtime.ts`),
so an element counts as arrived only once its top edge is 12% of a viewport height above the bottom
of the screen. At the document's end there is nothing left to scroll: the last screenful is clamped,
and any element whose **top** sits within `0.12 × viewport height` of the document bottom can never
cross that line. It stays held at frame 0 for good. Measured on the published animation fixture at
1280×720: page 1264px, max scroll 544px, and at that scroll the element rested at 640–720px with the
observer's edge at 633.6px.

Who this hits is narrow but plausible: a **short** element at the very end — a closing line, a credit,
a "Terima kasih" — since a tall one's top edge is far enough up to intersect. The 3-second failsafe
does not cover it (that only fires when `start()` never runs at all), and neither does anything else;
`play()` is one-shot and observer-driven.

Found by the e2e suite rather than in the wild: `animation.e2e.spec.ts` → *"arrives when the guest
scrolls to it"* put its `view` element last on the page and then failed, permanently, for exactly this
reason — the fixture was too short to express its own assertion. Fixed by giving the fixture a
trailing spacer and scrolling to `block: "center"` instead of `scrollIntoViewIfNeeded()`, which
scrolls the least it can and parks the element in the ignored band. **The product behaviour is
unchanged and unfixed.** Options if it ever matters: shrink or drop the bottom margin for elements
near the document end, or treat "scrolled to the bottom" as an arrival for anything still `pending`.
Both are runtime changes to the one feature whose half-working state is a blank invitation, so
neither was bolted onto a test fix.

### An HTML-string `components` breaks the published page, but only once used {#html-string-components}

GrapesJS parses a component's `components` string lazily through `DOMParser`, which does not exist
in Node — so a block renders fine in the editor and 500s on `/i/[slug]` the moment somebody places
it. Both runtime blocks now use component definitions; the block marketplace turned this from a rule
reviewers must remember into one the system enforces — `assertNoHtmlStrings` walks the tree, the
save endpoint's zod schema rejects a bare string, the column's JSON schema types `components` as an
array of objects, and the unit suite round-trips through a **headless** render. Remaining exposure:
the built-in grid/header/button blocks in `packages/editor` whose `content` is still an HTML string
(plain markup GrapesJS can also parse) — convert next. Sibling trap: `[data-env]` is **absent** on
the editor canvas, so a script defaulting it to `"production"` silently takes the wrong branch
there.

### A bound text value reaches the published page unescaped {#content-values-unescaped}

**Found while building Sample mode; it pre-dates that work and is not caused by it. Not fixed —
it needs its own decision, and this entry is the record of that.**

A `{type:"data-variable"}` bound to a text component's `content` is emitted into the HTML
**verbatim**. Verified through the real production path — `renderProjectData(pd, { env:
"production", contentValues })` — not just `getHtml`:

```
contentValues: { n: "<script>alert(document.domain)</script>" }
  → <div><div><script>alert(document.domain)</script></div></div>
```

A bound **`src`** *is* escaped (`&lt;img …&gt;`), so this is specific to text content.

Why it matters: `contentValues` is customer-supplied, validated only as
`z.record(z.string(), z.unknown())` with no sanitisation, and `/i/[slug]` injects the result with
`dangerouslySetInnerHTML`. So a customer can publish an invitation that runs script in **every
guest's** browser, first-party on the app's own origin. Guests are the many, and some of them are
signed-in users. The `/security` page makes checkable commitments, so this is the kind of gap that
has to be written down rather than left implicit.

What is *not* affected: **wishes**, which are stranger-supplied but written with `textContent` by
deliberate design (`wishes-block.tsx`); and bound image/style values, which are attribute-escaped.
The same exposure applies to `guest.values.*`, which the host types.

`asPlainText` on `DataVariableProps` is **not** the fix — it only affects
`ComponentDataVariableView.postRender`, i.e. the canvas view of a `data-variable` *component*, not a
`content`-prop binding and not headless output. Candidate fixes, none free: escape/sanitise
`contentValues` strings on the API write path (needs a decision on whether any markup is allowed);
or escape at the merge point in `withContentValues`, which would double-escape the already-escaped
attribute path. Deciding between them is a security change deserving its own review, which is
precisely why it was not bolted onto a UI feature.

### The repeater rides on GrapesJS internals {#content-fields-scalar}

Repeatable fields ship, on GrapesJS' own `data-collection`. Content fields are no longer
scalar-only — but the repeater renders by *cloning* its template item into the live tree, and three
side effects of that leak into saved data. All three were measured, not reasoned about; two are
handled, one is accepted.

- **Style a repeat item by its class, never its id.** An `#id` rule is cloned per row (`#tpl-2`,
  `#tpl-3`, …) and accumulates on every save; a `selectorsAdd` rule — the shape `serializeBlock`,
  `deserialize.mergeStyles` and the AI palette writer all emit — is *wiped* when a second row
  renders. Only a class rule is stable. The generated item carries `srg-repeat-item` for this
  reason; removing it is a silent data-loss bug.
- **A zero-row save bakes `display:none` into the stylesheet**, and on reload with *exactly one*
  row `rebuildChildrenFromCollection` early-returns and never clears it — the customer's first
  photo publishes invisible. Defended twice: repeaters default to one placeholder row, and
  `withoutCollectionArtifacts` sweeps the rule (plus orphaned clone rules) on the write path.
  Regression-tested in `content-fields/repeater-render.test.ts`; if that test is ever weakened,
  this comes straight back.
- **Duplicate ids inside a repeat, accepted.** Clones report the template's id by design upstream,
  so `#id`-keyed CSS applies to every row. Consequences: invalid HTML, and `#anchor` /
  `getElementById` resolve to the first row only. Not rewritten, because rewriting would unstyle
  rows 2..N — valid-and-broken is worse than invalid-and-working. Sold blocks are unaffected:
  `serializeBlock` refuses repeats outright.

Two limits worth knowing before promising anything: a repeat **cannot be sold as a block** (a
fragment carries no field definitions, so the buyer has nothing to repeat over), and repeaters
**nest one level only**. The old triage still holds — N of a *record* needs the repeater, N of a
*component* (gift accounts) does not, and those shipped without it. Check which a "repeatable"
request actually is.

### Some already-saved image bindings are gone and cannot be migrated {#lost-image-bindings}

Until the `updateSrc` override landed, `ComponentImageView` wrote each render's resolved src into the
model's `attributes`, that got saved, and the next load copied it over the `src` prop — which drops
the resolver's listener, because `ModelResolverWatcher.updateListeners` only re-registers keys whose
value is still a resolver. So **every image bound to a content field silently unbound itself on its
second load**, published invitations included: the picture freezes at whatever it resolved to once
and stops tracking the field.

`normalizeProjectData` migrates the documents saved *once* — the resolver is still in their JSON
next to the stale attribute. A document that has been opened again since is **not recoverable**: the
resolver is no longer stored anywhere, and nothing can tell a frozen binding from an image that was
always static. Those have to be re-bound by hand.

There is no inventory of which documents are affected. If it matters, the query is "images whose
`attributes.src` is a string and which sit inside a `data-collection`, or whose owning template
declares an `image` content field that nothing binds" — both are heuristics, not proof.

### Field renaming is blocked, not solved {#field-renaming}

A field's `name` is immutable after creation in both the Content Fields and Data Sources panels,
because a rename would orphan every `<source>.<record>.<field>` resolver already placed on the
canvas. **A repeater column's `name` is immutable for the same reason** — every binding inside the
repeat is `{collectionId, path: <column>}`, and a rename would blank them all with no warning.
Supporting it properly means rewriting binding paths across all pages — worth doing, but it is its
own piece of work.

---

### `BLOCK_ROLES` has no `share` value {#missing-share-role}

`srg-comp-share-1` is a real section but satisfies no role, so **a generator cannot place it**. It
could only claim `other`, and `RUNTIME_BLOCK_FOR_ROLE`'s contract is "a role in this map is never
authored as markup" — which of a catch-all is a wrong claim. Adding a value costs a Postgres enum
migration plus the versioned `_blocks_v` mirror (`apps/api/src/collections/Blocks/roles.ts`), so it
is worth folding into a migration cut for another reason. Until then the gap is: designers can drop
the block, the AI generator cannot.

### Component scripts do not run on a client-side navigation {#scripts-client-nav}

`renderPublicProject` injects the page with `dangerouslySetInnerHTML`, and **scripts inserted via
`innerHTML` never execute**. On a fresh load the browser parses them normally, which is how every
guest arriving from a WhatsApp link gets them; but a client-side navigation into `/i/[slug]` sets
the markup without running anything.

This predates animation — the countdown, the gallery lightbox, the RSVP form and the wishes wall
all share it, and each degrades visibly but harmlessly (a countdown stuck at `00`, a lightbox that
does not open). It is written down now because animation was the first feature where the same
failure would have been **catastrophic rather than cosmetic**: an entrance holds its element
invisible, so a page whose runtime never ran would publish blank.

What contains it, and what any future feature here must copy: nothing is hidden by static CSS. The
hidden state is `data-anim-state`, which only the runtime writes, so no runtime means a complete
static page. Asserted in CSS (`animation-css.test.ts`) and in a browser with JavaScript switched
off (`animation.e2e.spec.ts`).

**The public routes are `force-dynamic` and reached by direct link, so this is latent rather than
live. Do not add a client-side link into `/i/` or `/t/` without solving it.**

### An owner-placed embed talks to a third party directly {#owner-placed-embeds}

A customer may put a map or a video on their page, and the guest's browser then contacts Google or
YouTube itself — disclosing IP, user agent and referring origin. We send nothing, and such a party
is **not a sub-processor**, so it is deliberately absent from `/sub-processors`.

What contains it: the map is **click-to-load** by default and makes no request until a guest taps
(asserted on the wire in `sections.e2e.spec.ts`); the video uses YouTube's no-cookie host; and
neither is told the invitation's own address — the map via `referrerpolicy="no-referrer"`, the video
via the browser's origin-only default. `/privacy-policy` §sharing had claimed data reached third
parties in "only three ways", which was already false before this and is now corrected.

**If `mapMode` is ever defaulted to `always`, those pages must change in the same commit.**

Since ADR 0026's follow-up, an embed frame also carries `allow="autoplay; fullscreen"`
(`plugins/VideoEmbed/grapesjs-plugin.ts`). That is a **capability delegated to that third party**,
and it is why the value is written as a constant with a comment rather than assembled ad hoc: Chrome's
default allowlist for `autoplay` is `self`, so without it a designer who ticks Autoplay on a YouTube
video gets a still frame — but every name added to that string is another permission handed to
Google. `encrypted-media`, `camera`, `microphone` and the rest have no business there. There is still
**no `Permissions-Policy` header** anywhere in the app (`apps/web/next.config.js` has no `headers()`),
so this attribute is the only place the question is answered; a header would be the better seam if
one is ever added, and it would need to agree with this.

### The empty-block affordance measures before Tailwind has compiled {#empty-state-measures-early}

`COLLAPSED_ATTR` carries `min-height: 56px` and is set only for an element that measures shorter
than 24px. The measurement is honest; its **timing** is not. The flush is one `queueMicrotask`
(`EmptyState/grapesjs-plugin.ts`), while the Tailwind browser build is promise-chained behind an
`await`ed compiler creation — so the flush always wins that race, and any empty element whose height
comes from a not-yet-generated utility (`h-8`, a spacer, a hand-set `h-[12px]`) measures **0px** and
is stamped 56px tall. Nothing re-measures afterwards.

Layering cannot undo this one. [ADR 0022](./decisions/0022-an-editor-affordance-loses-the-cascade.md)
puts the declaration below `min-h-*`, but `min-height` beats `height` in used-value maths regardless
of cascade, so a designer's `h-8` still loses. Two related details in the same file: the plugin
listens on `canvas:frame:load`, which `FrameView` fires *before* `renderBody` injects the stylesheet
(`canvas:frame:load:body` is the correct hook), and on first load the wrapper view does not exist
yet, so that handler is a no-op and the real stamping happens from `component:mount` during
`renderBody` — earlier still.

The fix is to re-measure once the frame's stylesheets settle, which is a `MutationObserver` on the
frame `<head>` rather than a longer timeout: Tailwind rewrites its `<style>`'s `textContent` on every
incremental rebuild, so there is no single moment to wait for. **Symptom to recognise:** a short
empty spacer that is 56px on the canvas and correct on the published page.

### An embedded video is selected from the Layer Manager, not by clicking it {#embed-not-clickable}

`plugins/VideoEmbed/video-canvas-css.ts` sets `pointer-events: none` on `iframe[data-gjs-type="video"]`
in the canvas, so an embedded YouTube or Vimeo video cannot be selected by clicking it. It is selected
from the Layer Manager instead — or reached from the canvas indicator's ancestor breadcrumb, which
since [ADR 0028](./decisions/0028-canvas-chrome-is-one-docked-indicator.md) is the one canvas-side
route to the section holding it. Once selected, its name and actions are on that indicator and the
resizer still lives in `.gjs-cv-tools` outside the frame, so moving and resizing work normally.
(There is no badge or toolbar any more; that chrome is what 0028 removed.)

This is the price of ADR 0026. Core's wrapper `div` was catching those clicks — a cross-origin iframe
swallows every pointer event over its area, which is why core gives its inner element
`gjs-no-pointer` — and removing the wrapper is what makes the canvas DOM equal the published DOM. A
self-hosted `<video>` is a normal element in the frame's own document and stays clickable, which is
the case the change was for.

The real fix is the overlay layer ADR 0022 already considered and rejected for the empty-block
affordance: composite a transparent hit target above the frame from measured rects, the way Figma and
Framer do. It costs per-node rect tracking and scroll synchronisation, and it would serve both
features.

### A rotated element measures as its bounding box {#rotated-element-measurement}

`getBoundingClientRect()` on an element with a `rotate` returns the axis-aligned box
of the *rotated* shape, which is larger than the element and whose corners are not
its corners. Anything deriving geometry from it is wrong by that difference.

Three places care today. The *Free position* action measures a child against its
parent to seed `left`/`top`/`width`, and the selection handle derives the rotation
centre — the handle is fine, because a bounding box and the element share a centre,
but the action is not. Rotating first and then freeing an element therefore places
it slightly off. The **constraint pad**'s `measure()` reads the same way, so a
constraint written from the pad on a rotated element inherits the same error.

The **drag** does not, and deliberately: `dragConstraintStyleFor` moves the far edge
by a delta between two computed insets and never reads a size, so it is immune
([ADR 0042](./decisions/0042-a-drag-moves-a-constraints-numbers-and-never-its-mode.md)).
That is the asymmetry to remember — the same element's constraint is right when
dragged and slightly wrong when set from the pad.

Not yet guarded, because the gesture order that triggers it is unusual (rotation is
normally the last thing done to an element). The fix is `offsetLeft`/`offsetTop`/
`offsetWidth`, which ignore transforms — or refusing to free an already-rotated
element, which is one call to `parseRotate` in `canFreePositionNow`.

### GrapesJS binds bare letters, and nothing here asked it to {#bare-letter-keymaps}

`a`, `s`, `w` and `d` move the selection (parent, next sibling, previous sibling,
first child) and `backspace`/`delete` delete it — all from GrapesJS' own default
keymap set, none of it registered by this repo, and none of it documented anywhere
until [`editor-user-flow.md`](./features/editor-user-flow.md).

They are guarded by `!em.isEditing() && !Canvas.isInputFocused()`, so they do not
fire while text is being edited or a panel input is focused — which is why this has
never been reported. But "the canvas has focus and nothing is being edited" is a
common state, and in it a single keystroke moves the selection with no visible cause.
`d` is the one most likely to surprise, because it reads as a shortcut nobody would
guess is bound.

Left alone deliberately: they are also the only keyboard access the canvas has, and
`compliance/iso-27001-27701-roadmap.md` already records the canvas as
keyboard-inoperable. Removing them would make that worse before a designed answer
exists. Documented rather than changed.

### A numeric field deletes any value the property does not list {#fixed-values-deletion}

`PropertyNumber.parseValue` → `InputNumber.validateInputValue` keeps a non-numeric value **only** if
it appears in that property's `fixedValues`; anything else it coerces to `''`, and
`StyleableModel.setStyle` deletes any declaration whose value is exactly `''`. So typing a keyword a
property does not list does not fail — it removes the declaration, silently.

GrapesJS' defaults are thin: `['initial','inherit','auto']` for lengths, twelve font keywords for
`font-size`, and **`unset`/`revert` on nothing at all** even though both are legal everywhere in CSS.
Before [ADR 0031] that meant `none` vanished on every numeric field and `auto` vanished on
`font-size`.

Mitigated, not eliminated. `constants/default-undangon-style-manager-config.ts` now widens the lists
per property, and the value field routes anything still outside them down the raw path instead. But
the rule stands for anything added later: **a keyword that is not in a property's `fixedValues`
cannot be typed into its field**, and adding a property to a sector without thinking about its
keywords re-arms this.

There is also a latent GrapesJS bug behind it worth knowing: the check is
`new RegExp('^' + fixed.join('|'))`, which anchors only the *first* alternative — so `22inherit`
matches `inherit` and is read as `inherit`. `parseValueInput` matches keywords exactly instead.

### A style commit identical to its last partial writes no undo entry {#identical-commit-no-undo}

`Property.upValue` ends in a Backbone `set`. An unchanged value fires no `change`, so
`__upTargets` never runs, no style is written, and the UndoManager records nothing. For a gesture
that streams partial values and then commits the final one — a scrub, a slider drag — the commit is
*usually* identical to the last partial, so the whole gesture can end up absent from the undo stack.

GrapesJS hits this in its own input and works around it by writing `value - step` with `avoidStore`
and then writing the real value (`InputNumber.upIncrement`). Every scrub commit in
`StyleManager/fields/field-value.tsx` does the same. Anything new that streams partials and commits
has to do it too, and nothing enforces that.

### A raw style value and its Property model can disagree {#raw-value-divergence}

`calc()`, `var()`, an unknown unit and an unlisted keyword cannot pass through
`PropertyNumber.parseValue` without being destroyed, so the value field writes them straight onto the
rule with `addStyle` and fires `component:styleUpdate:<key>` by hand ([ADR 0031]). The declaration is
then correct and the Property model does not know about it.

In practice the panel re-reads on the next `style:custom` and `__upProp` pulls the raw value back in
as a string, so the divergence is brief. But it is real while it lasts, and a consumer that reads the
*property* rather than the rule — `matchPropertyBreakpoints` takes a `Property` — can be looking at a
stale value for a tick. Kept deliberately narrow for that reason.

### A percentage offset resolves against the padding box, and the drag measures the border box {#percentage-basis-mismatch}

`FreePosition`'s drag divides by `frame.getBoundingClientRect()` — the **border** box — while a CSS
percentage offset resolves against the containing block's **padding** box. On a frame with a border
the two disagree by twice the border width.

Pre-existing and invisible while everything was percentages, because the same basis was used to read
and to write. [ADR 0030] made the drag preserve `px` as well, and a px↔% round-trip is what surfaces
it: convert one way and back, and the element moves slightly.

Not fixed, because the basis is baked into every design already authored against it — changing it
would move existing invitations rather than correct them. The fix, if it is ever worth it, is to
measure `clientWidth`/`clientHeight` minus padding rather than the bounding rect, and to accept a
one-off shift on bordered frames.

**Narrowed by [ADR 0042](./decisions/0042-a-drag-moves-a-constraints-numbers-and-never-its-mode.md).**
A constrained drag recomputes the far edge as a delta between two computed insets rather than as
`frameSize - start - size`, so the mismatch no longer reaches the *offset* — only the `%` conversion,
which is exactly where it already was. This matters more than it sounds: had the far edge been
derived from the frame, a bordered frame would have landed it wrong by the border width **as a jump
on mouseup**, not as a quiet round-trip drift.

### A second instance of a control inherits the first one's accessible name {#duplicate-aria-label}

`SidebarResizer` hard-coded `aria-label="Resize the panel"` while there was one panel to resize. Phase
1 gave the inspector a resizable edge with the same component, and there were suddenly two separators
with one name: a screen-reader user heard "Resize the panel" twice with no way to tell which, and
`getByRole("separator", { name })` matched both, which failed three Layers tests with a strict-mode
violation. Fixed by making `label` a **required** prop — only the caller knows which panel it is.

The general shape is worth remembering, because nothing catches it: a component that names *itself*
is correct until the day it has a second instance, and the a11y regression is silent while the test
failure looks like a selector problem. When generalising a single-use control, the name moves to the
caller in the same change.

### `data-anim-state` cannot be asserted in the editor canvas {#anim-state-unassertable-in-canvas}

The obvious editor test for any animation preview — press play, watch the element flip to
`entering` — cannot be written. A `MutationObserver` on `data-anim-state` inside the canvas fires
for the write and reports the attribute **already gone** by the time its callback runs, so polling
never sees it either. Measured while building the group preview
([ADR 0046](./decisions/0046-a-typed-time-is-free-and-any-container-can-deal-the-cards.md)), and it
behaves identically for the *existing* single-element play button, so whatever strips it predates
that work and is not understood.

The consequence is only for tests, since the preview visibly works. Editor assertions go on
`--ain-dl` — the property the runtime writes — and `animation.e2e.spec.ts` asserts computed
`animation-delay` on the published page, where the whole chain is live. Anyone tempted to "fix" an
editor animation test by asserting the state should read this first.

### A long stagger is silently compressed {#stagger-tail-cap}

`STAGGER_TAIL_CAP` bounds the whole tail: whatever the interval, the last row starts within 8
seconds of the first. Forty rows at 250ms would want ten and get eight, with every interval
shortened proportionally and nothing on screen saying so. The cap is deliberate — a stagger that
runs longer than a guest's patience reads as a broken page rather than a flourish — but it means a
typed interval is a *request*, not a guarantee, once the group is large.

`STAGGER_ROW_LIMIT` (40) is the harder edge: past it the stagger is skipped entirely and every row
plays together. Both were raised from repeat-row values (600ms / 15) when stagger became available
on any container.

### A centred axis cannot be dragged, and nothing on the canvas says so {#centred-axis-immovable}

`margin-inline: auto` centres a box and carries no offset, so there is no number a drag could move.
`dragConstraintStyleFor` therefore writes nothing on a centred axis
([ADR 0042](./decisions/0042-a-drag-moves-a-constraints-numbers-and-never-its-mode.md) §5) — which is
the right call, because the two alternatives are worse: demoting to a start pin destroys the intent
silently, and encoding the offset as asymmetric insets reads back as a `stretch`.

The cost is that a **doubly** centred element does not move at all under the cursor — nor from the
keyboard, since the arrow nudge writes through the same function and inherits the same refusal —
and reads as broken. A singly centred one moves on its free axis only, which reads as stickiness. Neither is
explained anywhere the designer can see it. The workaround is one click in the pad; the fix is a
per-axis label on the drag, which needs Workstream D's canvas chrome
([`features/editor-layout-model-build.md`](./features/editor-layout-model-build.md) §5).

### Freeform OFF keeps the frame's own styles {#freeform-off-keeps-frame-styles}

Turning a container's Freeform mode off returns every child to flow, but the container's
`position: relative` and `aspect-ratio` are deliberately left alone
([ADR 0047](./decisions/0047-the-container-decides-the-gesture.md)): they are ordinary visible
declarations, and other arrangements may depend on them. The honest cost: after OFF the container
can be **taller than its reflowed content** until the designer clears `aspect-ratio` in the Size
group — the box holds the proportions freeform gave it, with the children now stacked at its top.
Recovery is one visible edit; removing the styles automatically could not be safely attributed to
this feature.

### The drop preview's cleanup rests on one event {#drop-preview-cleanup}

The flow-drag preview ([ADR 0048](./decisions/0048-the-drop-preview-is-drawn-from-the-sorters-events.md))
stamps a transient `data-srg-lifted` on the dragged element and clears it — along with the
indicator and the ghost — when the drag ends. Every exit path was verified to funnel through
`sorter:drag:end` in GrapesJS 0.23.2: drop, Escape (`Sorter.rollback`), and drop-on-nothing all
reach `finalizeMove`, which always fires it. `component:drag:end` and `block:drag:stop` are wired
as belt-and-braces.

The risk is an upgrade quietly adding an exit path that fires none of the three, leaving an
element at 40% opacity with no drag in flight. The tripwire is the Escape e2e in
`drop-preview.e2e.spec.ts`, which cancels mid-drag and polls everything clean — and the gate's
ordering assumption (`component:drag:start` fires before `sorter:drag:start`) is pinned by the
mid-drag test.

### A hand-typed `absolute` flips a container's gesture {#freeform-attribute-vs-derived}

A container is freeform by its `data-srg-freeform` attribute **or** by derivation — one element
child whose computed `position` is `absolute`
([ADR 0047](./decisions/0047-the-container-decides-the-gesture.md)). The derivation is what keeps
every pre-attribute document behaving as its designer left it, and it has a flip side: typing
`position: absolute` into one child in the CSS tab silently changes what dragging *every other
child* of that container does, with no attribute anywhere saying so.

Bounded, deliberately: the Freeform toggle reads the merged predicate, so the panel and the canvas
can never disagree about the answer — and turning the toggle OFF converts the very children that
caused the derivation, which resolves the ambiguity through the one control that exposes it.

### An auto-freed drag takes two undos to fully revert {#auto-free-two-undo-entries}

Dragging a static element **inside a freeform container** converts it and moves it in one gesture
([ADR 0045](./decisions/0045-designer-mode-is-the-default-and-a-gesture-converts-what-it-needs.md),
scoped by [ADR 0047](./decisions/0047-the-container-decides-the-gesture.md)),
but the undo stack holds **two** entries: the conversion and the drag. First ⌘Z returns the element
to where the drag picked it up — still free — and only the second restores flow. A designer
expecting one gesture ↔ one undo will press once and think it half-worked.

Deliberate, twice over: holding the undo tracker open across a gesture that can end anywhere
(mouseup off-canvas, Escape) leaks a suspended tracker, and folding the conversion into the drag's
terminal write would let an undone drag strand a half-conversion, since the drag's writer emits
edges only. Related: an **Escape-cancel** mid-drag leaves the element freed but unmoved, because
`Dragger.stop` restores `left`/`top` only.

### Arrow keys are claimed by the canvas in designer editors {#arrow-keys-claimed-in-designer-mode}

The nudge keymaps register with `prevent: true`, so arrows never scroll the canvas while a non-text
element has focus in a template or block editor — even when the handler then refuses (a static
element selected, the fluid viewport). Wheel and trackpad scrolling are unaffected, and arrows
inside any text entry still reach the field via the keymap gate ([ADR 0035]). If this ever needs
softening, GrapesJS hands the raw event to keymap handlers — a conditional `preventDefault` only on
a successful write is the shape, unverified.

### A class-anchored element is not a constraint {#class-anchor-not-a-constraint}

`readConstraint` reads `#id` declarations. `hasCompetingAnchor` also reads **classes**. So an element
anchored by `right-4` or `inset-0` reads as a `start` pin, and the drag clears the anchor with
`right: auto` on its final write rather than preserving a dock it cannot see.

Deliberate — there is no way to recover an offset from a utility class without resolving the class to
a value — and the anchor-clearing path is kept for exactly this case. But it means the canvas and the
pad describe the same element differently: the pad shows *Pin left* for an `inset-0` scrim, and one
drag makes that true. Only visible on elements positioned by Tailwind rather than by the panel, which
in this codebase is most of the ones nobody has touched yet.

### A constraint is read across every breakpoint, not the selected one {#constraint-reads-every-breakpoint}

`specifiedStyles` returns one declaration bag **per device media**, and every reader over it takes the
*last* non-empty value — the mobile-first cascade. That is right for the widest declared rule and
wrong for the one being edited: an element pinned `right` at Tablet and `left` at base, edited while
Phone is selected, reads as `end`, so the drag writes `right` into the **phone** rule and the box
jumps to the other side.

The flaw is inherited, not new — `dragUnitFor` and the constraint pad read the same array the same
way. What changed with
[ADR 0042](./decisions/0042-a-drag-moves-a-constraints-numbers-and-never-its-mode.md) is the blast
radius: in `dragUnitFor` a wrong answer costs a wrong *unit*, and here it costs a wrong *property*.

Not fixed in that change, because the fix is a `specifiedStyles` variant truncated at the selected
media and it has four callers, each of which has to be re-argued. Anyone touching per-breakpoint
geometry should do it there rather than patching one reader.

### A free drag on the fluid viewport would write the phone's position {#free-drag-fluid-viewport}

The `responsive` device carries `widthMedia: ""` on purpose, so a rule written while it is selected
lands at **base** — the same rule the phone reads — rather than minting a breakpoint nobody chose
(`constants/devices.ts` argues this, and it is right for a colour or a font). For px geometry it is
actively wrong: drag the resizer to 1100px, drag an element to what looks like the centre, and the
saved rule is `left: 430px` at base, i.e. off-screen on a 390px phone. There is no repair path —
`render/normalize-legacy-media.ts` only fixes the old `max-width` rules.

Designer mode therefore **refuses the drag on that viewport**, with a label saying so
([ADR 0027](./decisions/0027-free-drag-is-a-gesture-not-a-component-property.md)). The Style Manager
does not, and should not: typing a colour there is the case the empty `widthMedia` exists for. So the
inconsistency is deliberate and worth knowing about — the same viewport accepts one kind of edit and
refuses another.

### A fresh component can be born on a dead one's coordinates {#orphan-position-rules}

**The sweep this entry used to ask for already exists.** `withoutCollectionArtifacts`
(`content-fields/collection-artifacts.ts`) drops any `#id` rule naming an id no live component
holds, it is deliberately provenance-agnostic — its own docblock says *"an orphan #id rule is dead
weight whoever minted it"* — and it is on the save path for both resources
(`resource-editor.tsx:238`). `collection-artifacts.test.ts` pins it. Verified: the earlier version of
this entry would have sent a reader to build something that was already there.

What survives is the case the sweep **cannot** catch. `Component.getNewId` collision-checks a new id
against the live component list and **never against the stylesheet**, and for a project under a
hundred components it mints `i` plus three base36 characters. So a fresh element can be given a dead
one's id — and by the time the sweep runs that id is *live*, so the dead rule is kept and the new
element silently inherits a corpse's `left`/`top`. Free positioning makes such rules routine, which
is what turns a birthday-paradox curiosity into something a designer would actually hit.

Nothing guards it. The fix, when it is worth one, is to collision-check against `projectData.styles`
as well as the component tree — cheap, and it belongs in `getNewId`'s caller rather than in the
sweep.

### Unlocking a block does not restore its move handle until reload {#unlock-stale-toolbar}

**Half of this is now fixed, and the half that remains is unblocked.** There used to be two dead drag
entry points after an unlock; the toolbar's went with the toolbar itself
([ADR 0028](./decisions/0028-canvas-chrome-is-one-docked-indicator.md)), and every *action* is now
recomputed when a menu opens, so no menu item can go stale this way again.

What remains is the native one. `ComponentView.updateAttributes`, which is what would rewrite the
element's `draggable="true"`, re-runs only on `change:attributes` — so after
`setSubtreeLocked(block, false)` the model says draggable while the element still does not, and
dragging that heading on the canvas stays dead until reload.

⚠️ **Two `component:update:draggable` listeners do now exist** — `use-block-lock.ts:41` and
`canvas-indicator.tsx:90` — and **neither touches the DOM**; both only sync React state for the
padlock icon and the indicator. So this entry must not be read as "nothing listens". The missing
piece is specifically a listener that re-runs the *view's* attribute render across the subtree.

It surfaces hardest in designer mode, whose whole promise is that you can move things: a designer
unlocks a block precisely in order to rearrange it. The recorded blocker — "rebuilding a toolbar
mid-session interacts with the two plugins that append to it" — is **gone**: nothing appends to a
toolbar any more. The fix is cheaper than it reads: `renderAttributes` already pairs `updateAttributes()` with
`updateClasses()`, so it is a one-line call per node rather than new machinery — and going through it
is *mandatory*, because `updateAttributes` alone runs `__clearAttributes()` first and drops `class`,
including `gjs-selected` and every runtime class `plugins/VideoEmbed` warns about. What actually
costs here is the proof: nothing in the package asserts a canvas element's `draggable` attribute, so
this needs an e2e rather than a unit test. That is why it is still open.

### `srgFormat` is a key GrapesJS stores and never honours {#srgformat-is-stored-not-honoured}

A binding's display format rides on the resolver itself ([ADR 0034]), which works because
`isDataResolverProps` checks only `type` and `DataVariable.toJSON` strips only keys equal to
`defaults()`. The flip side: **GrapesJS will happily carry a misspelled key forever and say nothing.**
`getDataValue` rebuilds a four-key literal from its own attributes, so the format never reaches the
library at all — applying it is entirely ours, and so is noticing when it is not applied.

`FORMAT_RESOLVER_KEY` is exported from `datetime/format-naive.ts` so the writer
(`use-content-binding.ts`) and the readers (`plugins/ValueFormat`) cannot drift. Nothing enforces
that a future writer imports it. The symptom of getting it wrong is a date that renders raw — which
looks exactly like a binding nobody has formatted yet.

Second-order: if a library bump ever tightened that `toJSON` filter, every designer's format choice
would vanish on the next save with no warning. `render/date-format.test.ts` asserts the round trip
for that reason.

### A format on a script-consumed attribute would break the block that reads it {#format-on-script-attribute}

`plugins/Countdown` binds `eventDate` into a `data-target-at` attribute and parses it with
`naiveToEpoch`; `plugins/Agenda` does the same with `data-agenda-at`. Both are the *same content
field* a designer formats for display. Hand either script `Sabtu, 17 Januari 2027` and `naiveToEpoch`
returns `NaN`, so the countdown and every *Add to calendar* link fall into their unset state on every
published invitation — while the visible date looks perfect. It is the worst shape of failure: silent,
total, and invisible in review.

Two independent guards, which fail differently on purpose:

1. **`plugins/ValueFormat` cannot reach an attribute.** It overrides the `text` type's content
   seams, and nothing else. This is structural.
2. **`setFormat` refuses any trait but `content`.** So the picker never writes a format where one
   would be dangerous. This is a policy, and a future writer could bypass it.

`render/date-format.test.ts` and `plugins/Agenda/agenda.test.ts` both pin the raw attribute. What is
*not* covered: a hand-authored or imported project that carries a format on an attribute resolver
anyway — guard 1 ignores it, which is why guard 1 is the one that matters.

### `editor.getProjectData()` is O(document), and reads like a getter {#getprojectdata-is-o-document}

It serialises **every component and every style rule** in the project. Measured on a synthetic
template of 1,288 components and 1,718 rules: **63 ms**. It is named like a property access and used
like one, and that is the trap — `readContentFields(editor.getProjectData())` was sitting in three
live listeners, one of them (`ContentBinding/use-content-binding`) mounted **once per rendered trait
field**, to read a single `dataSources[i].schema` key. One keystroke in Sample mode cost 259 ms.
[ADR 0033] fixed those three with `editorContentFields`, which reads the source's `schema` attribute
directly — the same object, 0.004 ms.

**Every listener has since been converted** — `grep` finds no `getProjectData()` anywhere under
`plugins/DataSources/`, and the surviving callers are all one-shot (`Editor/provider.tsx`'s `getData`
and the `core:save` body, `blocks/serialize.ts` and `blocks/deserialize.ts` reading `fontFamilies` on
a save gesture). The rule is what remains, and nothing lints for it: **never call
`getProjectData()` from an event listener.** If you need one key, read the model that owns it.

### An unchanged value is not an event, and it has now bitten three times {#unchanged-value-no-event}

Backbone fires nothing when a `set` does not change the value. Three features have now tripped over
that, each from a different direction, and the pattern is worth naming because a fourth is likely:

| where | what was unchanged | symptom |
|---|---|---|
| [ADR 0031] — a style scrub | the commit equalled its last partial | the whole gesture was **absent from the undo stack** |
| [ADR 0033] — a bound field's write | the store already matched the draft, because the live write had landed | the canvas was right and **nothing persisted** |
| [ADR 0034] — a date format | the *resolved* value was byte-identical; only the resolver's format changed | the model and the published page were right and **the canvas never repainted** |

The common shape: **the interesting state sits beside the value rather than in it** — the undo entry,
the durability, the rendering — so a value-equality check is the wrong signal and every one of these
failed silently, with no error and a plausible-looking screen.

Each has its own fix and they do not generalise into one: `field-value.tsx` forces a diff the way
GrapesJS' own `InputNumber.upIncrement` does, `use-record-field.ts` tracks the last **committed**
value rather than comparing against the store, and `plugins/ValueFormat` listens on
`component:update:__data_values` because that is the thing that *does* change. What generalises is
the question: **when this state changes but the value does not, what fires?** Ask it before relying
on `change:<prop>`.

### A live write makes the store agree with the draft while the durable write is still owed {#live-write-hides-dirtiness}

[ADR 0033] splits a bound field's write into a cheap live half (`record.set`, so the canvas follows)
and an expensive commit half (the panel-wide `data` event, and in Sample mode the field's stored
`default`). The consequence is unintuitive and bit immediately: **after the live write, the record
holds the typed value and the commit has not happened.** Any "has this changed?" check measured
against the record therefore concludes *no*, cancels, and the durable half never runs.

The symptom is the worst available shape — the canvas is correct, the designer sees their value, and
nothing persists. It was found by a test, not by using the editor.

`useRecordField` and `SampleControl` both track a `committed` ref and measure dirtiness against that.
`useWriteCadence` deliberately owns no dedupe at all, and says so, so the next caller has to make the
same decision consciously. It is the same class of error [ADR 0031] hit from the other direction,
where a scrub read its base from a stale render-time snapshot.

### `Component.toJSON()` is a shallow clone, so its `components` is the live collection {#tojson-is-shallow}

`Component.toJSON` bottoms out in Backbone's `Model.toJSON`, which is `_.clone(this.attributes)`.
Every nested value is therefore the **same object the model is using** — `components` is the live
`Components` collection, `classes` is the live `Selectors` collection. `JSON.stringify` hides this
completely, because both have their own `toJSON`, so the value inspects as a plain array.

Anything that reads a component's JSON and *then* mutates or removes that component is reading a
handle, not a snapshot. `plugins/Link`'s conversion hit it exactly: read the JSON, `remove()` the
component, append the JSON as a `link`. The remove emptied the collection the definition was still
pointing at, and a button labelled *RSVP* converted to `<a><div></div></a>` — label gone, stray div
in its place. It looked like a parser bug and was an aliasing bug.

The fix there is `JSON.parse(JSON.stringify(...))`, which is the same normalisation a save performs
and preserves resolver objects intact. Nothing enforces it, and `plugins/Box` avoids the whole class
by re-parenting instead of rebuilding — which is the better move whenever it is available.

### `Component.remove()` destroys the component's `#id` CSS rules {#remove-destroys-id-rules}

Remove a styled component and `editor.Css.getRules()` no longer contains its `#<id>` rule — measured,
in `plugins/Link/link-plugin.test.ts`. So the trick `plugins/Link`'s conversion relies on, minting a
replacement with the **same** id so every `#id` rule keeps matching (`Component.createId` honours a
free explicit `attributes.id`), preserves the id and *not* the styling. The failure is quiet in the
worst way: the tree is correct, the id is correct, and the element is unstyled on screen.

The conversion snapshots the rules before removing and re-creates them after, across every
`mediaText` **and** `state` — and the state half is its own trap, because `selectorsToString()`
renders a `:hover` rule as `#id:hover`, so a naive equality filter drops every state a designer
wrote while the base rule survives and makes it look like it worked. `skipState` and `skipAdd` are
mandatory.

Two things this does *not* cover: a style whose value is a bound resolver (re-created from its
resolved value, which would break the binding — noted at the line, unreachable today because nothing
binds a style on a linkable element), and any future code that removes and re-adds a component
without knowing this. `plugins/Box` is safe only because it re-parents.

### An editor affordance bakes into canvas-derived thumbnails {#affordance-in-thumbnails}

**Fixed.** Both thumbnail paths screenshot the **live canvas DOM**, not the model, so anything
`canvasCss` paints lands in the stored image — and the two `onclone` handlers each stripped a
different, incomplete set. `editor.tsx`'s `buildResult` removed designer mode's four attributes and
no empty-state attributes, so every saved `previewImage` carried `min-height: 56px` on every empty
box; `save-block-dialog.tsx`'s `snapshotOf` removed two *classes* and no attributes at all, so a
block whose root is empty could be snapshotted with the "Drop into …" label at full opacity.

Both now call `stripAffordances` (`components/Editor/strip-affordances.ts`), which owns one list of
every affordance attribute and class and applies it to the clone root as well as its descendants.
`strip-affordances.test.ts` covers it.

⚠️ **Add to that list whenever a plugin paints an affordance from `canvasCss`.** This is the one leak
class the rest of the suite structurally cannot see: every other test asserts on `getHtml()` or
`getProjectData()`, and these attributes appear in neither — they exist only on the canvas DOM and in
whatever image was taken of it.

## Guests & wishes

### The wishes rate limiter is load-bearing, not a backstop {#wishes-rate-limit}

`POST /invitations/public/:slug/wishes` is the anonymous write with **no capability in front of
it** — the address is the invitation URL, meant to be shared. Where a request carries the ~59-bit
code (a guest's own RSVP, a check-in scan) that code is the control and the limiter is a backstop;
here the limiter *is* the control, and it is per-process and resets on deploy. Hence the honeypot,
link quarantine, duplicate suppression and per-invitation ceiling on the handler. **Shared-storage
rate limiting is the highest-value hardening item on this list.**

Since [ADR 0011](./decisions/0011-one-attendance-surface-two-write-paths.md) this endpoint carries
**two** shapes, not one: a wish, and a code-less attendance answer from the RSVP block. That widens
what an abuser can write here but adds no new route and no new guard gap — the point of reusing the
endpoint was that the guards above already existed. It does mean *"the wishes wall is the one place
with no key"* is no longer a true sentence, and `/security` was rewritten accordingly; if a third
open write path is ever added, check that page in the same change.

### An attendance answer with no code is not countable, and nothing may make it so {#public-rsvp-not-countable}

A code-less answer is a self-declared name in `wishes`. `rsvpTotals()` / `attendingHeads`
(`apps/web/components/pages/panel/guests/types.ts`) read `guests` and only `guests`, and that is
the boundary the two tables exist to hold: anyone can submit twice from two devices, so joining
these into a total would put a stranger in charge of a catering figure. The Wishes panel counts
them under *Attendance only* for the same reason — folding them into "On the page" would also
report a number the host could disprove by opening their own invitation.

Two traps sit next to this. A message-less row must never reach the public wall (one `where`
clause: `message: { exists: true }`) or it renders as a blank card on somebody's wedding page. And
the duplicate guard's null branch is **silent** when wrong — `{ message: { equals: undefined } }`
compiles to `message = NULL`, matching nothing, so every retry would store another row with no
error; `equals: null` is the spelling that means *is null*, and one test exists solely to catch it.

### Guest rate limiting is per-process {#guests-rate-limit}

`utils/rate-limit.ts` guards the two anonymous guest endpoints with an in-memory sliding window: two
API instances mean two independent windows, and a deploy resets it. Proportionate *because* the real
control is the ~59-bit guest code. Stated plainly on `/security`. Revisit before running more than
one instance.

### Nothing sweeps an old guest list or wall {#retention-sweep}

Deleting an invitation deletes its guests (`deleteInvitationGuests`, a **`beforeDelete`** hook —
`afterDelete` would run after Postgres nulled the reference and orphan every row) and its wishes.
But a customer who leaves last year's wedding in place keeps its guests' names and phone numbers,
and its wishes, indefinitely. This is the first personal data here belonging to people who are
**not users**. Decide a retention window, state it in the privacy policy, then enforce it — in that
order, and it needs a scheduler this repo does not have. A wish also has no writer-side takedown:
the person who wrote it can only ask the host, or `privacy@`.

---

## Billing

### The watermark is derived twice, at two altitudes {#watermark-twice}

Production computes `watermark` in the API (`resolveWatermark`); preview gets it from a second HTTP
call to `GET /teams/:id/entitlements`. Both paths are tested to agree, but the deeper fix is one
mechanism: make `watermark` a `virtual: true` field with an `afterRead` hook on `invitations`, gated
so list views do not resolve per row.

### Expiry is evaluated lazily, not swept {#lazy-expiry}

No jobs infrastructure, so `resolveTeamEntitlements` treats a past `currentPeriodEnd` as expired *on
read* and best-effort flips the row. Correct for every entitlement check, but a lapsed subscription
can sit showing `active` in the admin list until something reads it, and **nobody is warned before a
term ends** — in-app notifications exist now, but a warning has to fire on a date nobody is
necessarily looking at, which is a scheduler problem rather than a channel one. `/i/[slug]` also sets
`revalidate = 120`, so a free-plan watermark can linger up to two minutes after an upgrade. A
scheduler fixes both.

**Monthly terms multiply this by twelve.** Since the business tiers went on sale monthly as well as
yearly ([ADR 0021](./decisions/0021-monthly-terms-on-manual-billing.md)), a monthly customer has
twelve unwarned lapse opportunities a year instead of one, and each surfaces as somebody noticing a
feature is gone rather than as an alert. The ~17% yearly discount prices that risk; it does not
remove it. This is now the strongest argument for the scheduler.

### Purchased seats are never re-charged {#seats-recharge}

They live on the subscription row and survive renewal and plan changes, so a team pays once and
keeps them. Current behaviour rather than a considered price — the open question is recorded in
[`business/monetization.md`](./business/monetization.md) §7.

### The seat read/write split is powerful and therefore dangerous {#seats-split}

`contentManage`, `userCanManageContent`, `canManageMedia`, `attachTeamBeforeChange` and
`POST /invitations/from-template` all scope **writes** to *seated* members while reads stay
team-wide. A bug in `effectiveSeats` or `seatedMemberIds` would silently strip write access from
paying customers — so both **fail open** on a resolution error, personal spaces short-circuit first,
and `seats.int.spec.ts` asserts the *seated* member is unaffected. Keep that positive assertion
whatever else changes.

### Money moves by hand {#manual-money}

Plans, entitlements, quotas, orders and the operator screens all ship. What remains is operational:
an operator is now **notified in-app** when an order arrives (`notifyOnOrderCreated` → every
`system-admin`/`admin`), and the buyer is told when it is settled — but nothing emails or pages
anyone, so the queue still needs somebody signed in and looking. **Decide who owns the queue**
before this is load-bearing; the alert removed the "nobody knew" failure, not the "nobody is on
duty" one. Note also
`plans.priceCents` is in minor units platform-wide while IDR has no circulating subunit — Rp 49.000
is stored as `4_900_000`, and mis-reading that is a 100× pricing error.

---

## API

### The storage meter charges for originals, not for disk {#storage-understates-disk}

`teamUsage` and `enforceStorageQuota` both sum `media.filesize`, which is the **uploaded original
only**. Payload also writes a `thumbnail`/`card`/`tablet` variant per image, and `media-thumbnails`
rows (one derived canvas snapshot per invitation, template and block, replaced in place) carry no
`team` and are not metered at all.

**The multiplier is size-dependent, not a constant — do not quote a single number.** The derivatives
are fixed-dimension, so they dominate a small upload and are marginal on a large one. Measured: on a
dev library of small images, disk was **2.1×** the metered figure (a 400×300 thumbnail came out
*larger* than a 2 KB original); on a 12 MP photo the three derivatives are about **1.03×** the
original. Client-side WebP moved the ratio *up* — to roughly **1.3×** on that photo — because it
shrinks the original far more than the already-small derivatives. The absolute bytes fell sharply in
both cases; only the ratio rose.

So the amount a team costs beyond its allowance depends on what it uploads. This is deliberately
**not** "fixed" by widening the sum: doing so would retroactively push existing teams past limits
they are already inside and break uploads for paying customers, which makes it a **pricing decision**
rather than a bug — decide the basis (originals, or all bytes written) and, if it changes, migrate
limits with it. Whatever is chosen, `teamUsage` must stay the one function both the meter and the gate
call, or `/billing` and the hook will disagree.

### Video is streamed from the API container's own disk {#video-egress-from-local-disk}

Since [ADR 0025](./decisions/0025-self-hosted-video-is-allowed-at-a-hard-cap.md) a customer can
upload a video, capped at 10 MB. There is still **no CDN and no object storage**: media is local disk
on the API container (`staticDir: 'media'`, bind-mounted), so every guest who opens an invitation
streams the whole file from that one box. 100 guests × 10 MB is 1 GB of egress for one invitation,
and a design with a background loop is a design whose bandwidth is almost entirely that file.

The 10 MB cap is what makes the arithmetic survivable; it does not make it free, and it does not
scale with the number of invitations that carry a clip. Nothing meters or rate-limits reads — the
static route is deliberately open, because a published invitation is unlisted rather than secret.

**What to watch:** egress on the API container, and whether one popular invitation can starve the
rest. **What would fix it:** object storage with a CDN in front, which is the same prerequisite
`storage-limits-were-sized-for-images` below and the ROADMAP's video entry both point at.

### Plan storage limits were sized for images, and now meter video {#storage-limits-were-sized-for-images}

`storageMb` is 50 on Free and 1024 on the cheapest paid tier, and those numbers were chosen when
every row in `media` was a photograph — an upload was hundreds of kilobytes, and the interesting
question was how many of them a team kept. A 10 MB video is a fifth of the entire Free allowance in
one file.

Nothing is broken: `enforceStorageQuota` counts it correctly and refuses the upload that crosses the
line. But the *shape* of the limit no longer matches what it is limiting — a Free team can hold five
clips and nothing else, and will hit the wall in a way the published copy (*"50 MB penyimpanan
aset"*) is technically honest about and practically surprising.

It also compounds `storage-understates-disk` above in the opposite direction from images: a video has
**no derivatives**, so for once the meter and the disk agree — which means the ratio between metered
and actual bytes now depends on a team's *mix*, not just on its image sizes.

**This is a pricing decision, not a bug.** Decide whether video counts against the same allowance or
a separate one before raising the cap.

### A video keeps its metadata; an image does not {#video-keeps-its-metadata}

`Media.upload.resizeOptions` exists specifically so sharp runs on every image and drops EXIF — the
collection's own docblock calls that a *control* rather than a side effect, and `/security`'s
data-handling section relies on it.

**Nothing does the equivalent for video.** There is no transcode (ADR 0025 avoids the problem rather
than solving it), so an uploaded `.mp4` is stored byte-for-byte with whatever its container carries:
creation time, device model, and on some phones a location. That file is then served to anyone
holding the invitation link.

The exposure is narrower than the image one was — a wedding clip is shot at the venue the invitation
already names — but it is a real difference between two things a customer would reasonably assume
behave alike. **Do not let a public page claim otherwise:** the security page's wording covers image
metadata specifically, and it must not be widened to "uploads" while this is true.
→ [`compliance/iso-27001-27701-roadmap.md`](./compliance/iso-27001-27701-roadmap.md)

### Image compression is best-effort; the metadata strip is not {#compression-best-effort}

Two different guarantees, and conflating them would be a mistake in opposite directions.

**Size savings are best-effort.** `compressImageForUpload` bails — returning the original untouched —
on a browser that cannot encode WebP, on one whose `createImageBitmap` ignores its options bag, on
GIF/SVG/WebP/AVIF, on anything under 100 KB, above 40 MP, or whose WebP does not come out at least
10% smaller. So byte reduction must **not** be modelled as a guaranteed cost saving in pricing or
capacity planning. It is also silent by design: a bail-out is a correct outcome and the UI does not
report one.

**The metadata strip *is* a control**, because it happens server-side in
`Media.upload.resizeOptions` and therefore covers API-key uploads the browser never touches. That is
the only reason `/security` and `/privacy-policy` are allowed to mention it. If that option is ever
removed, those claims must come out in the same change — `media.int.spec.ts` → *"strips camera
metadata from an uploaded image"* is what fails.

### Payload trusts the client's `Content-Type` for anything that is not an image {#client-declared-mime}

`generateFileData` sets `fileData.mimeType = file.mimetype` verbatim for a non-image, and
`checkFileRestrictions` falls back to the *extension* whenever `file-type` returns nothing — which it
always does for a text format, since text has no magic bytes. So for any text-shaped mime type on the
allowlist, the stored and served `Content-Type` is whatever the uploader claimed. The static route is
deliberately session-free, so the file comes back from **our own origin**, where the `payload-token`
cookie lives, and there is no CSP anywhere in the repo to fall back on.

This is closed for the one text type `media` accepts: `normalizeLottieUpload` stores only the
re-serialised output of its own parser, under a mime type it pins itself, and refuses anything not
shaped like a Lottie. **The rule for the next one is the same** — do not add a text-based mime type to
`Media.upload.mimeTypes` without a `beforeOperation` hook that parses it and pins the type. Adding it
"just for a config file" or "just for SVG fonts" reopens this. Pinned by
`lottie.int.spec.ts` → *"refuses HTML wearing a .json extension"*.

Images are not exposed the same way, but for an incidental reason rather than a designed one:
`resizeOptions` forces every image through sharp, which throws on bytes that are not an image. That is
a side effect of a control that exists to strip EXIF, not a mime check.

### Field-level access runs *after* `beforeOperation`, so a hook cannot gate on it {#field-access-ordering}

A `beforeOperation` hook sees the **raw request body**. Any field-level `access.create` — including
`Media.scope`'s `isAdminField` — has not run yet, so `args.data.scope === 'platform'` in such a hook
proves nothing about who is asking: a normal user can send it, pass the check, and have the field
stripped a moment later, leaving a row that the hook believed was admin-authorised.

That is exactly how the first version of the Lottie upload gate shipped, and it is a shape that will
recur — the pattern "only an admin can set this field, so requiring the field is an admin check" reads
as sound and is not. **A `beforeOperation` hook that needs a role must check the role itself.**
Pinned by `lottie.int.spec.ts` → *"refuses an animation from a non-admin, whatever scope they claim"*,
which asserts the absence of the leaked row rather than only the rejection.

### An embedded video is a third-party request we do not control {#embedded-video-third-party}

Video is delivered by embed, so when a guest opens an invitation carrying one, their browser talks to
YouTube or Vimeo directly. We never send those providers data, and they are **not** sub-processors —
adding them to `/sub-processors` would wrongly trigger the DPA's 30-day-notice machinery for a
relationship that does not exist. But the request happens on page load, before any consent, and what
it sets is governed by the provider's policy rather than ours.

Two things bound it, and neither is a guarantee. The Video block defaults to
`provider: "ytnc"` — youtube-nocookie, which sets no tracking cookies until playback — and the cookie
policy already tells customers plainly that embedded content can set its own cookies and that the way
to avoid it entirely is not to add the block. **A designer can switch the provider to plain `yt` or
`vi` at any time**, which is why no page claims the no-cookie player as a control: it is a default,
not an enforcement. Making it one would mean removing the other providers.

### Re-encoding to sRGB is silent and irreversible {#srgb-conversion}

A 2D canvas is sRGB, so a Display-P3 photo has its saturated reds and greens clipped on the way
through — visible on florals and skin tones, which is the subject matter here. **The original is never
retained**, so this cannot be undone. A `display-p3` canvas was considered and rejected: `toBlob`
gives no guarantee an ICC profile is embedded, so wide-gamut pixels would be reinterpreted as sRGB
downstream, which is wrong colours rather than clipped ones. The platform library uses quality 0.9 to
soften it on the one surface where a designer would notice.

### Notifications are written outside the caller's transaction {#notify-out-of-transaction}

`notify()` calls `payload.create` **without** `req`, deliberately, so a failed notification cannot
poison the transaction of the order or team update that triggered it — on Postgres a failed INSERT
aborts the whole transaction and a `try/catch` around it changes nothing. The cost is the converse: a
notification can survive a primary write that rolled back, leaving a row whose link points at
something that never existed. A stale link on an error path, traded against a failed notification
killing a paid order. The real fix is an after-commit queue, which needs a scheduler.

**The constraint this puts on the schema is the part that will bite.** `notifications` may not hold a
foreign key to a table a trigger's transaction might have locked: a `team` relationship was built and
removed because `notifyOnMemberAdded` fires from inside an open `teams` UPDATE and the FK check
deadlocked against it. The surviving `recipient` → `users` FK is safe only because no trigger
currently fires from inside a transaction that writes that user's row — check that before adding
one. See [ADR 0008](./decisions/0008-notifications-per-recipient-out-of-transaction.md).

### Nothing prunes notifications {#notification-retention}

One row per recipient per event, and no retention window. The bodies quote order numbers and amounts
today, and would quote guest names and wish text once the deferred RSVP/wish triggers land — personal
data accumulating with nothing to sweep it, which is exactly the gap
[`compliance/iso-27001-27701-roadmap.md`](./compliance/iso-27001-27701-roadmap.md) tracks. They are
deleted with their recipient (`deleteUserNotifications` on `Users.beforeDelete`), so account deletion
is clean; what is missing is age-based expiry, and that needs a scheduler. A user can dismiss their
own in the meantime.

### A string relationship id fails validation, and only on write {#string-relationship-id}

Payload rejects `invitation: "2793"` for a numeric-id relationship with *"invalid relationships:
2793 0"* — a 400 that names the value and gives no hint that its **type** is the problem. Reads are
unaffected (a filter is a query, not a validated write), so a panel built on `useParams` loads its
list perfectly and only fails to create. Coerce at the client boundary; check it on the next
relationship a client writes.

---

## Ops

### `NEXT_PUBLIC_*` is baked into the web image, so the image is environment-specific {#next-public-baked}

Next **inlines** every `NEXT_PUBLIC_*` value into the JavaScript bundle during `next build`. They
are properties of the *image*, not the container: setting one in compose, in `env_file`, or on the
host changes nothing, and correcting one requires a rebuild and a new tag rather than a restart.

Three consequences that keep catching people:

- **The same web image cannot be promoted between environments.** A staging deploy is a second CI
  build with a second set of build args, not a redeploy of the tested artifact. That is a real
  weakness in the release story — the thing tested is not byte-identical to the thing shipped.
- **A wrong value ships silently.** Before this was fixed, `COPY . .` swept `apps/web/.env` into
  the build context and the image happily baked `http://localhost:3000/api`. The root
  `.dockerignore` now excludes every `.env`, and `apps/web/scripts/check-env.mjs` fails the build
  on a missing required var.
- **Turbo can replay a stale build.** `.env*` is in the `build` task's `inputs`, but CI passes
  these as build args, which is not a file. They are now listed under `build.env` in `turbo.json`
  so they are part of the cache key. Without that the env check passes while the artifact is
  wrong — validation that cannot see the thing it is validating.

Full detail: [`ops/deployment.md`](./ops/deployment.md#the-one-that-bites).

### `@repo/env` is compiled for the Edge runtime, so `process.env` is all it may touch {#env-package-edge-safe}

`apps/web/instrumentation.ts` imports `@repo/env`, and because `apps/web/proxy.ts` exists (Next 16's
renamed middleware, always Edge), Next compiles instrumentation for the **Edge runtime as well as
Node**. Everything reachable from the package's main entry — `src/index.mjs` → `src/check.mjs` →
`src/report.mjs` — is therefore traced into the Edge bundle, where any `process` property other than
`process.env` is a **build** error, not a runtime one.

Two guards that look sufficient and are not:

- `instrumentation.ts`'s `if (process.env.NEXT_RUNTIME !== 'nodejs') return` is a *runtime* check.
  The module graph behind the import is traced and compiled regardless.
- Optional chaining (`process.stderr?.isTTY`) does not help either. Turbopack flags the member
  expression itself, so guarding the access changes nothing.

`formatReport` used to sniff `process.stderr.isTTY` for colour and broke `turbo dev` on exactly this.
TTY detection now lives in `packages/env/src/tty.mjs` behind its own `@repo/env/tty` entry point,
which only the raw `node` CLIs (`ops/preflight.mjs`, `apps/web/scripts/check-env.mjs`) import, and
`formatReport` takes `color` as a parameter that defaults to off. Keep it that way: a Node-only API
added anywhere under `src/index.mjs` breaks the web build, not just its own caller.

### A streamed `pg_dump` can store a snapshot of a failed dump {#backup-stream-trap}

`pg_dump | restic backup --stdin` is the obvious way to write a database backup and it is wrong.
restic commits the snapshot when the stream ends, so a `pg_dump` that dies partway — or
immediately, on a bad password — still produces a **stored snapshot** containing a truncated or
empty dump. `set -o pipefail` makes the script exit non-zero, but the junk is already in the
repository, where it counts towards `--keep-daily` and can push a real backup out of the retention
window.

Verified, not theorised: the streaming form left a **0-byte snapshot tagged `db`** behind when
`pg_dump` failed. `ops/backup/backup.sh` now dumps to a file, checks its size, and only then hands
it to restic, which makes the failure mode structurally impossible.

### Backup retention is pinned by two public pages {#backup-retention-promise}

`KEEP_DAILY=7`, `KEEP_WEEKLY=5`, `KEEP_MONTHLY=0` — max age ~35 days. Not a tuning choice: the
privacy policy's retention table and the security page both state a **35-day** rolling window, and
the privacy policy tells users *"a deletion reaches backups as they age out."* The common default
of six monthly snapshots would retain deleted personal data for roughly six months while the page
promises 35 days. Change the flags and the pages together, never one alone.

### `api` cannot be scaled horizontally {#api-single-instance}

Rate limiting is per-process, so a second API instance silently multiplies every limit by the
instance count. The compose topology runs exactly one on purpose. Revisit before adding a second —
see the known gaps in [`ops/deploy-checklist.md`](./ops/deploy-checklist.md).

### Migration / push drift — ten migrations deep and biting {#migration-drift}

Dev syncs the schema via `POSTGRES_PUSH`, so committed migrations show as *not run* while their
columns already exist, and `payload migrate` against dev stops on an interactive data-loss prompt
(which also hangs any non-interactive context). Reconcile before any deploy. Full detail and the
two hard-won workarounds are in [`ops/migrations.md`](./ops/migrations.md).

---

## Hygiene

### A keymap's `preventDefault` is conditional on a focus test we do not control {#keymap-prevent-is-conditional}

`Keymaps.add` runs `opts.prevent && canvasView.preventDefault(e)` **inside**
`if (ableTorun || opts.force)`, where `ableTorun` is
`!em.isEditing() && !Canvas.isInputFocused()`. So a shortcut the gate refuses also
loses its `preventDefault`, and for a browser-owned combo the browser wins — Ctrl+D
bookmarks the editor.

`isInputFocused()` is more forgiving than it first looks: `notTextable` defaults to
`['button', 'a', 'input[type=checkbox]', 'input[type=radio]']`, so focused buttons
and links are exempt, and it was measured returning `false` after load, after a
canvas click and after a panel-button click. **A `<div tabindex>` and a
`[role=menuitem]` are not exempt**, and in those states every keymap — undo, redo,
copy, paste, delete — goes quiet along with its prevent.

The Layers row **was** the live instance of that and no longer is: it is a focusable
`<div>` so `F2`/`Enter` have somewhere to land, and clicking its label silenced
every shortcut while clicking its gutter (focus stays on `<body>`) did not. It now
carries `data-keymap-transparent` while it is the selection, which is in
`canvas.notTextable` — [ADR 0035](./decisions/0035-panel-elements-opt-out-of-the-keymap-gate.md).
⚠️ **Supplying that option replaces GrapesJS' own list rather than extending it**, so
`NOT_TEXTABLE` re-lists the four defaults; dropping `button` from it would silence
every shortcut after a click on any button in the editor.

`plugins/General` also claims Ctrl/⌘+D in the **capture** phase on both documents,
unconditionally except for real text entry (`hotkeys.ts`). That covers the one combo
whose failure mode is the browser acting; the rest are left on GrapesJS' gate,
because two disagreeing focus tests would be worse than one strict one — which is
also why the marker is opt-**in** and the abandoned `isInputFocused` override stayed
abandoned. **Anything else focusable added to a panel has to opt in**, and nothing
lints for it.

Not covered, and worth knowing: no test can assert "the browser did not act".
Playwright's `keyboard.press` goes through CDP and never fires Chrome's own
accelerators, so `hotkeys.test.ts` pins the rules and the e2e pins the shortcut —
neither can see the bookmark dialog.

### A `.ts` module under `src/components/` is unreachable from `apps/web` {#exports-tsx-first}

`@repo/editor`'s exports map has `"./components/*": ["./src/components/*.tsx", "./src/components/*.ts"]`
— **`.tsx` first**. `tsc` falls back to the second alternative; **Turbopack does not**. So a non-React
`.ts` module under `src/components/` type-checks perfectly and then fails `next build` with
`Module not found`.

Measured, by walking into it: `pnpm check-types` was 7/7 green while `pnpm --filter web build`
reported the error for `components/Editor/strip-affordances`. Every *other*
`@repo/editor/components/…` import in the app resolves to a `.tsx` file, which is why the trap had
never been sprung.

The workaround is an explicit single-string entry beside the pattern, which is what
`strip-affordances` now has — the same escape hatch `./plugins/Agenda/agenda-field` uses. The real
fix is to reorder the array (`.ts` before `.tsx`) or split the pattern in two, and neither is free:
reordering would make every existing `.tsx` resolution take the slow path first, and nothing tests
resolution at all.

⚠️ **The type gate cannot catch this**, which is the part worth remembering. Adding a non-React
module under `src/components/` needs a `pnpm --filter web build` before it is believed.

### The font picker previewed from a hardcoded localhost {#font-preview-localhost}

**Fixed.** `seragam/font-picker/item.tsx` built every preview `src` from
`http://localhost:3003/api/font/…`, so **every font thumbnail in the picker 404'd on any deploy** — or
was blocked as mixed content on an HTTPS page. It now reads `FONT_SOURCE_URL`
(`NEXT_PUBLIC_FONT_SOURCE_URL`), which had existed for exactly this and was imported by nothing, and
renders no image at all when that is unset rather than requesting `undefined/font/…`.

Recorded because of *how* it hid: it was filed under **dead scaffolding**, and it was not dead. The
chain `editor-config.tsx` → `field-font-picker.tsx` → `font-picker/index.tsx` → `item.tsx` is live,
and this was the render body of every row. A file that looks like a leftover is worth a grep before
it is worth a verdict.

### Every font ships every weight, every style, every subset {#font-face-crossproduct}

`plugins/font-picker/grapesjs-plugin.ts` builds one `@font-face` per **subset × weight × style** a
family declares, whether the document uses any of them or not. A variable family with nine weights
in two styles across three subsets is 54 rules from one click, and a combination the family does not
actually publish (italic at a weight it has no italic for) yields a jsDelivr URL that 404s —
silently, because a failed `src` in `@font-face` is not an error anyone sees.

Nothing has broken yet: the rules cost bytes in the published stylesheet rather than requests, since
a browser only fetches a face it uses. The exposure is page weight and a `@font-face` block that
grows with every family a designer tries, plus the absence of any `preload` — first paint on an
invitation shows a fallback and swaps (`font-display: swap`).

The fix, when this matters, is to emit faces for the weights and styles the project's own rules
name, the way `blocks/serialize.ts` already narrows fonts to the ones a saved block declares.
Pinned by nothing — measure the published `<style>` on a font-heavy template before deciding.

### The drag indicator's indent is a different number from the row's {#drag-indicator-indent}

`layer-manager/index.tsx` positions the drop line at `marginLeft: dragLevel * 10 + 20`, where
`dragLevel` is `cmpPointerOver.parents().length` — a count of **GrapesJS parents**. A row's own indent
is `level * 10`, where `level` counts **rendered rows**. Those two agree only while every ancestor is
rendered, and the block-summary collapsing in `layer-item.tsx` exists precisely to render fewer rows
than there are components.

So on a collapsed block the line sits at an indent that does not correspond to any row. It has always
been approximate; found while fixing the row wrap, and left alone because the fix is to derive the
indicator's indent from the row it is drawn against rather than to re-count parents, which is a
change to the drag rather than to the indent.

### The Layers row's gutter is a dead zone twice over {#layer-gutter-dead-zone}

The caret-and-icon column (`ItemMedia`, `layer-item.tsx`) is a plain `<div onClick>`
outside the focusable part of the row, and two things follow that were found while
auditing the keymap gate and deliberately left:

- **It cannot be reached by keyboard.** The tree can be focused, navigated and
  renamed from the keyboard, but not *expanded* — the only expand/collapse
  affordance is this click target, and it takes no focus (which is exactly why
  shortcuts kept working when a designer clicked there).
- **It is outside `[data-layer-item]`**, which is what the drag-reorder hit test
  resolves through `document.elementFromPoint(...).closest(...)`
  (`layer-manager/index.tsx`). A drag begun or hovered over the gutter finds no
  target and returns early, so the left ~10% of every row silently refuses to
  reorder. (Until the row-wrap fix this was worse than it sounds: a deep row folded
  its content onto a second line, so the *whole first line* was gutter and therefore
  dead. That half is gone; the gutter column itself is still dead.)

Also unchanged, and a behaviour question rather than a bug: the eye toggle does not
`stopPropagation` while the pencil and padlock do, so **hiding a layer also selects
it** — the canvas selection jumps to whatever you just hid.

### A style binding inside a repeat resolves the last row, silently {#style-binding-in-a-repeat}

**Handled, and the mechanism is worth knowing.** A style write lands in a CSS rule,
a `CssRule` has no `collectionsStateMap`, and every row of a repeat shares the
template item's id — so a `currentItem` resolver in a rule cannot be per-row.
Measured over three rows:

```
CSS : #i8n8{background-color:#00ff00;}   ← one rule, holding the LAST row's value
```

Every swatch paints the same colour, and it is a colour from the data, which is what
makes it plausible rather than obviously broken.

The Style panel now offers repeat columns and routes them to a **`data-srg-style-*`
attribute** instead of a rule, hoisted into a declaration by
`render/bound-styles.ts` and `plugins/BoundStyles`
([ADR 0038](./decisions/0038-a-bound-style-is-an-attribute-the-render-path-hoists.md)).
A hand-authored resolver in `styles` still behaves as above;
`render/attribute-resolver.test.ts` keeps that as a pin.

⚠️ Two live traps come with the attribute channel, both measured, both easy to
reintroduce:

- **A write on a rendered row does not reach its siblings.** `attributes` is a
  per-instance symbol override *because* it holds a resolver — the same fact that
  makes it per-row. Clearing a binding from the first swatch left rows two and three
  marked and painted. Every write goes through `bindTargets`, which fans out to the
  symbol main and every instance.
- **A synchronous canvas write is erased.** One re-resolve fires six
  `change:attributes`, two of them *after* `component:update:attributes`, each
  running `__clearAttributes()`. The paint is deferred a microtask for that reason,
  and must never hang off `component:update:attributes:<key>`, which fires before
  the clear.

### `getAttrToHTML` drops its options on images and videos {#image-attr-opts}

`ComponentImage.getAttrToHTML` and `ComponentVideo.getAttrToHTML` call `_super`
**with no arguments** (`grapes.mjs:34773`, `:35807`), so the base sees
`opts?.keepInlineStyle !== true` and deletes `attrs.style`. `render-project-data.ts`
passes `keepInlineStyle: true`, and it is silently ignored for those two types —
measured: a `span` publishes its inline style, an otherwise identical `img` does not.

Nothing in the product relies on an inline style on an image today, and bound styles
are unaffected (the `attributes` callback runs *after* `getAttrToHTML`). Left alone
because the fix belongs upstream, and recorded so the next person to lose an image's
inline style does not spend the afternoon on it.

### The trait picker offers repeat columns for a `collection` trait {#collection-column-binding}

`TraitManager/trait-property-field.tsx` passes `repeats` and `onBindInRepeat`
unconditionally, including when the bindable trait is `collection` — a nested
repeater's `source`. Picking a column there routes to `applyCollectionBinding`, where
`contentFieldNameFromPath` returns `undefined` for a bare column name and the raw
column name is used as `dataSource.path`, which is not a resolvable root path.

Nothing refuses the combination and nothing reports it: the inner repeat simply
renders no rows. Pre-existing, found while mapping the trait side for [ADR 0038],
and left alone because nested repeaters are one level only and the fix belongs with
whoever next touches that panel.

### An RTE round-trip may drop a bound style on a text's child {#rte-marker-reparse}

Exiting the RTE re-parses a text component's inner HTML into fresh child components.
Whether a `data-srg-style-*` marker on such a child survives that parse is
**untested**: every bound text the product ships is `editable: false`, so the case is
not reachable today, and a designer would have to add their own editable text inside
a repeat row and bind a style on it.

Recorded rather than assumed. The children do get fresh `component:mount` events, so
the canvas would repaint *if* the attribute survives — which is the thing to check.

### Dead scaffolding {#dead-scaffolding}

`apps/docs` is a Next starter with zero references from any config, but `pnpm-workspace.yaml` globs
`apps/*`, so it is pulled into `turbo run build` and `turbo run check-types` and costs time in both.
Safe to delete.

⚠️ **`/testing-editor` is *not* dead**, whatever its name suggests. `architecture.md:248` documents it
as the one route that runs the editor with no session, record or database; `app/robots.ts:35`
deliberately excludes it; `plugins/ContentFields/index.tsx:18` carries a guard *for* it; and
`content-fields.md:578` tells the reader to use it. Deleting it would remove the documented way to
exercise the editor without a DB.

### The HTML brief is a curated dashboard, not a mirror {#html-dashboard}

`PROJECT_BRIEF.html` is now a hand-authored dashboard of **highlights** (summary, status board,
roadmap, journey), sourced from `STATUS.md` / `ROADMAP.md` / `journey.md`. It no longer tries to
mirror the whole brief, which is what made the old full-mirror sync expensive. Re-sync its four
source sections by hand after a material change; it will never need to track the domain model or
this register.

### GrapesJS' resizer mis-measures `vh` and silently drops `rem` {#resizer-units}

Two upstream faults in `CommandResize.convertPxToUnit`, both measured on a live canvas at the Mobile
viewport (frame 390×844, editor window 1280×720):

- **`vh`, `vmin` and `vmax` divide by bare `window.innerHeight`** — the *editor* window — while `vw`
  correctly uses `el.ownerDocument.defaultView`. A 100px resize became `13.889vh` (÷720) instead of
  `11.848vh` (÷844). The error is not a fixed factor: it moves with the editor window size, so the
  same gesture writes a different value on a different screen.
- **`rem`, `em` and `ch` have no case at all** and fall through to a `default` branch that rewrites
  the unit to `px`. The number is not mislabelled, but a `rem`-authored size silently becomes
  px-authored after one resize — and this is a Tailwind codebase, where rem is the common unit.

**Corrected** in `plugins/Resize/resize-units.ts`. `CommandResize`'s `updateTarget` triggers
`component:resize:update` and then does `!styleUpdated && updateStyle()`, so a listener calling
`updateStyle(custom)` **replaces** the write rather than racing it — and the event carries `rect`, the
pixel dimensions, which is what makes even `vh` recoverable after GrapesJS has already miscomputed it.
The listener recomputes against the **canvas** document's own window and root font size.

Two limits remain, both deliberate. **`ch` is still left as px**: its basis is the advance width of a
digit zero, which cannot be measured without laying out text, and a guess would be worse than the
honest fallback. And the correction itself is covered by unit tests over pure arithmetic plus the
listener's bail-outs — a resize gesture on a real element needs designer mode on a compositing canvas,
which the one database-free editor route does not carry, so **that last hop is unverified**.

### Panel visibility is invisible to headless tests {#visibility-needs-e2e}

`Property.isVisible` skips its `requires` branch entirely when called without a `sectors` argument,
which is what happens when there is no Style Manager *view*. So a **headless editor reports every
sector visible regardless of configuration**, and a vitest assertion about what the panel shows
passes whether the panel is right or broken.

This is not hypothetical: the Flex sector never rendered in the shipped editor for months, and the
first attempt at a vitest guard for the fix passed against the *unfixed* config. Anything asserting
what a designer actually sees in the Style panel belongs in Playwright, not vitest.

### Persisted geometry is silently ignored on first paint {#persisted-geometry-hydration}

`useLocalStorage`'s default `initializeWithValue: true` reads storage inside a `useState`
initializer. Under SSR the *server* cannot, so it renders the default into the HTML; during
hydration the client initializer **can**, and returns the stored value — so the hook's own mount
effect then calls `setStoredValue` with a value **identical** to the one already in state. React
bails out of that re-render, and the DOM keeps the server-rendered default forever. State and screen
disagree, with no error anywhere.

It bites any component that persists geometry and renders it unconditionally. The right-hand
inspector did exactly that: `localStorage` said 420, the panel sat at 280. Pass
`{ initializeWithValue: false }` so both environments start at the default and the mount effect is a
real state change — accepting one frame at the default, which is why that panel has no width
transition.

The **left** panel escapes it by accident, not by design: it applies its width only while a plugin is
selected, and selecting one is itself a state change. Do not read that as the pattern being safe.

⚠️ Also note this is invisible to a unit test — it needs a server render and a hydration, so the
guard is a Playwright assertion after `page.reload()`. See
`apps/web/tests/e2e/style-panel-sectors.e2e.spec.ts`.
