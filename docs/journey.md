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

## 2026-08-12 · Images compress to WebP in the browser — and stop carrying GPS

JPG/PNG uploads are now decoded, capped at 2048 px on the long edge and re-encoded as WebP before
they leave the device; a 12 MP phone photo lands a fraction of its original size, and the storage
quota and `/billing` meter pick it up for free because `filesize` is the post-transform count. It
goes in `useAssetLibrary().upload()` — the only place `_file` is set — so every surface, and any
future caller, inherits it by construction.

The upload limit was the sharpest find on the way in: `maxSize: 8 MB` was rejecting files **before**
`handleDrop` ran, i.e. turning away exactly the photos the feature exists to shrink. It is now 25 MB
in, 8 MB enforced on the *result*, with a real server-side ceiling behind it — `proxy.ts` is a
rewrite, so the dropzone had been the only limit in the stack.

**The privacy finding was the strongest argument, and it was not the one we started with.** Payload
only routes a file through sharp when one of `resizeOptions`/`formatOptions`/`trimOptions`/
`constructorOptions` is set, and `media` set none — so a JPEG was stored byte-for-byte with its EXIF
intact and served from the deliberately-open static route. Proven, not assumed: a 5,227-byte fixture
came back out at 5,227 bytes still leaking its device model. Adding `resizeOptions` makes sharp run,
which auto-orients and drops metadata, and *that* is what turned this into a control the public pages
may state — client-side stripping alone could never cover an API-key upload, which is why the server
option had to land before a word changed on `/security`. The justification that matters is
third-party: a customer who obtained consent to publish a photograph of a guest did not obtain
consent to publish where that guest stood.

Rejected along the way: top-level `formatOptions` (it would have quietly stopped the incompressible-
noise fixture tripping the 1 MB storage-quota test — the test would have kept passing while testing
nothing); a `display-p3` canvas (`toBlob` guarantees no ICC profile, so wide-gamut pixels would be
reinterpreted as sRGB — wrong colours rather than clipped ones); and marshalling test fixtures as
byte arrays across the Playwright bridge, which exhausted the Node heap.
→ [RISKS: compression-best-effort](./RISKS.md#compression-best-effort) ·
[storage-understates-disk](./RISKS.md#storage-understates-disk) ·
[`compliance/iso-27001-27701-roadmap.md`](./compliance/iso-27001-27701-roadmap.md)

## 2026-08-12 · Video, by embed — and a core component that never rendered

Asked as "compress video to WebM before upload, cap it at 100 MB". Video turned out not to be
supported at all — `mimeTypes` excludes `video/*`, `MEDIA_KINDS` is a closed enum without it, and the
upload ceiling is 25 MB — and self-hosting does not fit: the Free tier is **50 MB total**, so one
100 MB file is twice the whole allowance, and with no CDN every guest would stream it from a single
container. Client-side WebM transcoding is worse than it sounds: `ffmpeg.wasm` needs
`SharedArrayBuffer`, which needs COOP/COEP headers, which would break the font service that published
invitations depend on. So video is delivered by **embed**, which costs nothing and gives guests
adaptive streaming we could not match. The reasoning is parked in `ROADMAP.md` rather than lost.

**The find was that GrapesJS's own `video` component does not render headlessly.**
`ComponentVideoView.updateSrc` ends `videoEl.src = src` — the canvas DOM, never the model. So a saved
project holds `provider` + `videoId` and no URL, and a published page emits
`<iframe allowfullscreen></iframe>` with nothing to load: the video plays perfectly for the designer
and shows an empty box to every guest. Exactly ADR 0007's shape, in a component nobody wrote. Fixed
with a runtime plugin that copies the resolved URL onto the model — the URL builders live on the model
prototype, so they work headlessly — running in all three environments so it also repairs projects
saved earlier. Pinned by a unit test whose first case asserts the *broken* behaviour without the
plugin, and by a published-page assertion on a fixture deliberately stored without a src.

Two smaller things: the block's `class: "w-full"` was silently dropped all along (GrapesJS wants
`classes: [...]`), and `rel` defaults to `1`, so YouTube was set to suggest other channels' videos at
the end of somebody's wedding video. Also fixed a live bug found on the way: dragging an **audio**
file onto the canvas created an `image` component pointing at an `.mp3`.
→ [RISKS: embedded-video-third-party](./RISKS.md#embedded-video-third-party)

## 2026-08-12 · The Payload admin, organised

Twenty collections and a global rendered as one flat list, with `Block Usages` beside `Blocks` and
`Media Thumbnails` beside `Media`. The clustering already existed — as comments in
`payload.config.ts` and subsystem headings in `architecture.md` — so this moved that knowledge out of
comments and into the UI: seven `admin.group`s named from vocabulary the repo already owned, plus
`defaultColumns` for the three list views that had none and four labels that dropped the prefix their
group heading now supplies (`Media Thumbnails` → Thumbnails, and so on).

Two things worth knowing for anyone editing it. **The `collections` array is now the sidebar order** —
Payload builds groups on first appearance across `[...collections, ...globals]` — so the file is
ordered to match the panel and the curated cluster comments moved with their entries. And **it had to
be all-or-nothing**: the reducer seeds a "Collections" heading first and only drops it when empty, so
grouping nineteen of twenty would have put a stray heading above the lot.

The usage ledgers went under Billing rather than a Marketplace heading, because marketplace is not a
collection cluster — it is the `listing` field group on templates, blocks *and* packs, and a
collection can only live in one group. Nothing was hidden: `group: false` was available for the four
low-signal entries, but hiding Notifications *because its access rule is strict* would be more
confusing than showing it.

Verified UI-only the way it should be: `payload-generated-schema.ts` byte-identical, no new migration,
and the only `payload-types.ts` changes are JSDoc lines from two added descriptions.

## 2026-08-13 · Repeatable fields, and three GrapesJS behaviours that had to be measured

Galleries and agendas were the most-requested shape and the last thing content fields could not
express. GrapesJS 0.23 had shipped the repeater the whole time — `data-collection` /
`data-collection-item`, unused here — so the feature is mostly *adoption*: a `repeater` control with
columns, a pre-bound Blocks entry per declared field, a *This repeat* section in the variable picker
writing `{collectionId, variableType: "currentItem", path}`, and an add/remove/reorder row editor in
the customer form. Rows ride as an array inside the same reserved `values` record, so
`renderProjectData` and the API needed no change at all.

The interesting part was what a headless spike found before any of that was written. The repeater
renders by *cloning* its template into the live tree, and three side effects of that reach saved
data — none of them documented, all three shape-dependent in a way that reading the source does not
reveal. An `#id` rule on a repeat item is cloned per row and accumulates on every save (measured:
`styles` going 1 → 5 → 9 → 13 → 17); a `selectorsAdd` rule — the shape `serializeBlock` emits — is
*wiped* the moment a second row renders; a **class** rule is stable across all row counts. So
class-styling the item is a correctness rule, not a convention, and it is why two of the three
problems simply do not arise.

The third had no such escape. Saving with an empty list bakes `#<id>{display:none}` into
`data.styles`, and on reload with **exactly one** row `rebuildChildrenFromCollection` early-returns
and never clears it — the customer's first photo publishes invisible, and a second photo hides the
bug. That is the first thing every customer does. It is defended twice: repeaters default to one
placeholder row so the rule is never minted, and `withoutCollectionArtifacts` sweeps it (plus the
orphaned clone rules) on the write path. The regression test walks the whole sequence.

Two limits were drawn rather than papered over. A section containing a repeat **cannot be sold as a
block** — a fragment carries no field definitions, so the buyer would have nothing to repeat over,
and its rules are the shape that gets wiped — so `serializeBlock` refuses it by name. And that
refusal exposed an older bug worth more than the feature: `core:save` never caught a rejected
`onSave`, so the serializer's guards, whose entire job is to refuse a save, had been refusing it
**silently** — no toast, no console entry, and a designer who believed their work was saved.

## 2026-08-13 · Content Fields grows a Sample tab, and the same value learns two jobs

Two complaints that turned out to be one problem. A designer could not see their template with real
content in it — the only channel was a one-line *Placeholder value* box whose value reached the canvas
**only on reload**, because defaults are seeded once in a `useMemo` at mount. And a customer starting
from a thin template got a blank, unusable-looking invitation.

The same value sat behind both, unnoticed: `field.default` already renders on the designer's canvas
(templates pass `contentValues: null`, and `withContentValues(pd, null)` *is* the defaults) and already
becomes the customer's starting `contentValues` via `contentFieldDefaults`. Nobody had a decent way to
author it. So the panel gained a **Fields / Sample** toggle, and a sample value simply *is* the shipped
default — one value, two jobs, no new schema key. Making the template look right while designing is now
the same act as making a customer's copy start out complete.

The first design was wrong and worth recording. A single effect that diffed the record against the
schema and mirrored the difference looks obviously right, and it has two bugs that only show up when
you build it: it writes on mount for every repeater (a repeater's record always holds one blank row
while its schema may hold no default), and clearing a value never converges, because the schema drops
empty defaults so `""` and absent alternate forever. A diff has to decide when two values are equal;
writing explicitly deletes the question. Both failures are now pinned as regressions.

Three other things fell out. The field controls were **split from their record binding**, because a
repeater's cells live at `record.get('gallery')[i].caption` — unaddressable by `useRecordField` — and
the alternative was a duck-typed fake `DataRecord`, a cast no compiler can check. One widget set, two
bindings. `withoutContentValues` became **unconditional** on the write path: templates had been
persisting a `content` record that nothing ever read again, so a designer editing those cells in the
Data Sources panel watched the work vanish. And defaults are now **typed and coerced on read**, which
fixed a live bug rather than a hypothetical one — the dialog stored every default as a trimmed string,
so a Number field shipped `"25"`, the customer's form types it as `z.union([z.number(), z.literal("")])`,
and the Save button therefore did nothing at all, silently, with no error anywhere.

One finding was left deliberately unfixed: a bound text value reaches the published page **unescaped**,
verified through the real production render path. `contentValues` is customer-supplied and `/i/[slug]`
injects it with `dangerouslySetInnerHTML`, so a customer can run script in every guest's browser. It
pre-dates this work, the mitigation is a genuine decision (sanitise on write, or escape at the merge
point and unpick the double-escaping on the attribute path), and bolting it onto a UI change would have
been the wrong way to make it. It is written up in `RISKS.md#content-values-unescaped`.

Then a bug report that was worth more than the feature: **every image in a repeat showed the same
picture.** `ComponentImageView.updateSrc` writes the *resolved* src into the model's `attributes`, and
a repeat's rows are symbol instances that share `attributes` — the collection overrides only `locked`,
`layerable` and `__data_values`. So each row resolved its own src correctly and then wrote it to the
same place, last one winning. It hid because `getHtml()` lets the `src` *prop* win in output: the
published page was right and only the editor canvas was wrong, so no test on rendered HTML could see
it — and the original assertion counted `src` matches rather than checking they differed, so it passed
against three identical pictures. The resolved path was being **saved** into `attributes.src` too,
which the next load copies over the prop. Fixed by dropping `type: "image"` for bound images inside a
repeat: a plain `img` has no such view, so the resolver survives in the attribute and resolves per
row. The regression now asserts the per-instance *attributes* differ, and was checked by reverting the
shape and watching three tests fail.

The same feature came back twice more, from one report: *"the logo duplicates, it renders the latest
image."* Neither cause was the one the shape of the report suggested, and chasing the second one
turned up a bug much larger than the one reported.

The reported half was that the image simply was not bound — but the reason a designer could not
*tell* was that binding one **hid itself**. Binding an image inside a repeat replaced the
`type: "image"` component with a plain `img`, and `replaceWith` detaches the original, which was left
selected — so the Properties panel went on describing a component no longer on the page. Worse,
`type: "default"` inherits none of the image type's traits, so the replacement offered only Id and
Title: no Source row, nothing to clear. Bind correctly, see no evidence of it.

Then the user asked the obvious question nobody had: *why does it become a Default block at all?*
The answer was one line of GrapesJS — `ComponentImageView.updateSrc`, which is
`model.addAttributes({ src: model.getSrcResult() })`. It writes each row's resolved src into
`attributes`, which collection rows **share**, so the last row overwrote all of them. Every
workaround in this feature existed to route around that line.

Measuring whether it could be fixed instead turned up the real bug. The poisoned attribute was being
*saved*; `ComponentImage`'s constructor copies `attributes.src` over the `src` prop on load; and
`ModelResolverWatcher.updateListeners` drops a key's resolver listener the moment that key is set to
a plain string. Chained, that means **every image bound to a content field silently unbound itself on
its second load** — repeat or not, published invitations included:

```
saved after view : {"attributes":{"src":"/hero.jpg"},"src":{…resolver}}
reloaded, resaved: {"attributes":{"src":"/hero.jpg"}}      ← resolver gone
html after data change: <img src="/hero.jpg"/>             ← no longer tracks
```

So the fix is at source: the view writes its own element instead of the model, holding the invariant
that **an image model never carries a resolved `src` attribute**. The resolver moves to the `src`
prop, which GrapesJS already marks per-instance for a collection row
(`getSymbolOverride()` → `['locked','layerable','src']`) — the attribute is not a workable
alternative on a real image, because `getAttrToHTML` overwrites `attr.src` from the prop and would
publish the placeholder SVG on every row. A composed `updateAttributes` re-asserts `src` after the
base class's `__clearAttributes()` wipes it, which is the half no headless test can see.

That deleted the whole workaround — the hand-supplied trait list, the trait-resync sweep on load and
selection, the third binding applier, the component swap and the selection chasing it — and gave the
image type back: asset manager, resize handles, `alt`, the empty-state placeholder, and a component
that says "Image". Documents in the old shape are migrated in `normalizeProjectData`, which runs
before `grapesjs.init` and so before the constructor can do its damage. Documents already past the
unbind are **not** recoverable — the resolver is no longer in the JSON — and have to be re-bound by
hand.

The verification trap is worth recording, because this feature has now fallen into it twice: the bug
produces **correct published HTML and a wrong canvas**, since `getAttrToHTML` lets the prop win in
output. No assertion on rendered markup can see it. The regression test is instead that no row's
model carries a `src` attribute after the shipped view method has been driven against a stub element.

The second finding was real but unrelated, and the reporter had guessed it: a repeat stores one item
and renders N clones, so **every row published the template's ids verbatim** — three elements
answering to `#iimh`. Invalid HTML, and invalid quietly: `getElementById` and every `#anchor` resolve
to row 1. It cannot be fixed on the models, because the rows are symbol instances sharing one ccid
*and* `attributes` — writing an id onto row 2 writes it onto rows 1 and 3. They only become distinct
things once serialized, so the rename happens on the rendered string, stated as "occurrences 2..N of
any id get a suffix" rather than reaching into collection internals. Styles are **mirrored** onto the
new ids, never moved: `componentFirst: true` means `#id` is what the Style Manager writes, so
renaming alone would have traded invalid markup for rows 2..N losing every style. The mirror builds
rule models directly — `Css.addRules` needs the browser's CSSOM and returns an empty array headless,
silently, the same trap as `DOMParser` being absent in Node.

## 2026-08-14 · The block panel audits itself: one attendance question, four categories, four fewer blocks

Two problems, found by reading every block in the panel rather than by a bug report.

**Attendance was asked twice.** The Wishes block carried a *Hadir / Tidak Hadir / Mungkin* selector
under the heading "Konfirmasi kehadiran" — character for character the heading the RSVP block uses
for its own `<h3>`. Both on one page, which nothing prevented, and a guest answered the same question
twice into two tables meaning two different things: a badge on a message, and a number a host caters
against.

The obvious fix had a hole worth recording, because it is the reason the duplication existed at all.
**The RSVP block was inert without a `?to=` code**, and a free team has `maxGuests: 0` — no guests,
no codes. Deleting the wish selector would have left the free tier unable to ask the one question
every invitation asks, and nesting RSVP inside Wishes (always possible; neither type sets `droppable`)
does not help, because a nested RSVP hid its form too. The duplication was the free tier reaching for
attendance through the only door it had.

So the RSVP block became the only block that asks, on both tiers, and it picks where the answer lands
by **whether the reader holds a capability — never by a trait**: with a code, `guests.rsvp`
(countable, seats, door QR); without one, a `wishes` row with no message (self-declared, never
totalled, filtered off the wall). Both shapes go to the one existing endpoint because every guard an
uncapability-protected write needs already lives there. → [ADR 0011](./decisions/0011-one-attendance-surface-two-write-paths.md)

Three things this turned up that no amount of reading the diff would have:

- **The duplicate guard fails silently with no message.** `{ message: { equals: undefined } }`
  compiles to `message = NULL` in the Postgres adapter, which matches nothing — so every double tap
  would have stored another row, with no error anywhere. `equals: null` is the spelling that means
  *is null*. There is now a test whose only job is this, and reverting the fix does make it fail.
- **`setChoice` recomputes party-size visibility on every click**, so hiding party size for the
  code-less path with a one-off `hidden = true` was undone the moment somebody pressed "Hadir". It
  reads a flag held for the whole render instead.
- **`/security` claimed the wishes wall was "the one place with no key"**, and that RSVP's security
  "rests on an unguessable code". Public-mode RSVP made both sentences false, and a public page
  promising a control it does not have outranks every other item in a change. It, the privacy policy
  and the DPA were rewritten in the same commit — and the privacy page turned out to have been stale
  since the earlier wishes work, still claiming RSVP stored a private message.

**The category vocabulary was worse than the duplication.** Fifteen of seventeen blocks sat in a
category labelled **"Seragam"** — a leftover from the `srg-` prefix, shown to users, containing every
primitive and every invitation section in one undifferentiated pile. Categories were bare strings, so
ordering fell out of plugin registration order via a `Map`'s insertion order; reordering the plugin
array silently reordered the UI and nothing asserted it. The `category` plugin option that produced
"Seragam" was **dead code** — no call site passes `pluginsOpts` — and four blocks bypassed it with the
literal anyway, so setting it would have split one category in two.

Now: **Layout · Basic · Invitation sections · Content**, declared once in `blocks/categories.ts` as
real Category objects with explicit `order` and `open`. The panel groups from `blocks` rather than
`mapCategoryBlocks`, because `getCategoryLabel()` throws away the id, the order and the open state —
and because GrapesJS never removes an emptied Category, so grouping from the blocks that exist is the
only way a section disappears with them. `order` had to be sorted by hand: GrapesJS reads it as a CSS
flex `order` on its own panel and gives a React renderer nothing.

Four blocks went. **Header 1 and Header 2** were unmodified Tailblocks demo navbars, complete with a
hardcoded "Tailblocks" wordmark and links reading "First Link" through "Fourth Link" — scaffolding
that shipped, carrying a third party's branding, on a product whose pages have no navbar. **Audio**
was a second, worse path to something the cover block already owns, and the asset manager already told
users so. **1/2/3 Grid** became one **Columns** block with a trait.

Columns is where the design work was. The number of children is the source of truth, `columns` is a
setter and a mirror, and `grid-cols-N` is derived — so a hand-deleted cell, a paste, an undo and a
generated `{ type, columns: 3 }` all converge. The mirror is deliberately unclamped, and getting that
right took a test: writing the real count back through the same handler the trait uses ran it through
`clampColumns`, so a pasted six-column row was **silently amputated to four**, losing two columns of
content. A flag distinguishes "reporting what exists" from "asking for a number". Shrinking re-parents
the surplus cells' children rather than deleting them, via `append` — which preserves component
identity, and with it the ids every style rule the designer wrote is keyed on.

The block is registered on all three environments, which is not decoration: `init` is what reconciles
cells against `columns`, so without it a project holding the one-line form would publish two cells
instead of three. And it sets neither `SRG_GROUP_PROP` nor `lockDefinitions` — both belong to the
section blocks and both would break a layout primitive, the group flag worst of all: it would render
the row as a leaf in Layers, hiding every cell, and hand every selection inside it a lock button whose
first press **persistently** freezes the layout and travels to whoever buys the block.

Old `div.srg-layout-row` trees need no migration and got none. They keep their classes, their
droppable-only-cells restriction and their resize handles, because the HTML parser had already turned
every `data-gjs-*` attribute into a real prop at drop time. There is deliberately no `isComponent` to
upgrade them: it runs only in the parser, so it would miss saved JSON entirely while hijacking pasted
markup — two behaviours for one tree, worse than one honest gap.

One last thing the e2e suite taught: adding two posting tests broke five existing ones, and the
failure read as a broken feature ("Terlalu banyak percobaan") rather than as test isolation. The
public write limit is five per ten minutes **per client**, and every Playwright context arrives from
one loopback address, so the whole suite shared one budget. Specs now bucket as their own clients via
`x-forwarded-for` — which is not weakening the control, since they *are* separate visitors and the
limiter is keyed on that header by design.

## 2026-08-14 · Five blocks for the rest of the reading order — and a binding that saved itself as a literal

`BLOCK_ROLES` already named fifteen sections an invitation is made of. Four had blocks. The filter for
which of the remaining eleven deserved one was the rule that map's own docstring states — *"every
other role is presentational and gets generated"* — applied honestly, and it picked five:
**countdown** (a ticking clock needs a `script`), **agenda** and **gallery** (the rows are the
customer's data, so a repeater), **location** (core `map` renders headlessly but **its address cannot
be bound**, so a customer could not change their own venue), and **share** (clipboard, plus a URL
that must have the guest's capability code stripped).

Hero, story, quote, footer, divider and a profile pair went the other way entirely: **seeded
marketplace fragments**, not plugin code. The `blocks` collection, the Library panel and
`insertBlockFragment` all existed and seeded nothing, and a fragment is editable and resellable by a
designer where a plugin is neither. The rule, written down: *script or repeat → a plugin; neither → a
fragment.*

**The finding that changed the block template.** A countdown's target date is neither text nor an
image, so it cannot go through the bind picker (`content` and `src` only) and has to ride on a custom
attribute. That works — and it is **silently destroyed by `attributes: { class: [...] }` on the same
node**, which is how all four earlier blocks write their classes. `initClasses` lifts `class` out of
`attributes` with a `set` built from already-evaluated values, so the resolver watcher drops its
listener and the binding is **saved as a literal date**, while the rendered HTML stays correct. A
customer's field quietly stops driving the block and re-binding by hand is the only repair. Measured
across three shapes, fixed by using the `classes` key, and pinned by a test that asserts the *broken*
case on purpose — so a GrapesJS bump fails there rather than by un-binding two shipped blocks.

**A second date problem, one layer down.** A `date` content field stores a naive string, and
`new Date()` on one is not merely ambiguous but *inconsistently* ambiguous: a date-only value parses
as **UTC** (seven hours early for everybody) while a datetime value parses as **viewer-local**
(correct only for a guest whose phone is set to Indonesian time — i.e. wrong for exactly the relative
abroad a forwarded link reaches). So a naive string is now stamped with the **event's** offset, and
the offset is a trait rather than a constant, because Indonesia has three zones and a Makassar
wedding stamped WIB is an hour out for every Jakarta guest. Asserted under two `TZ` values.

**Three more traps, each found by a test rather than by reading:**

- **The countdown's interval cannot be guarded by a boolean.** `ComponentView.reset()` hands the
  script a brand-new element on every `script-props` change, orphaning the old element's timer — one
  forever-ticking interval per trait flip. A handle plus `isConnected` self-cleanup is what works, and
  it is why the cover block's `__srgDialog` pattern was not copied: same hole, benign there only
  because a detached dialog fails its own `contains` check.
- **A gallery card with no photo publishes as a grey mountain.** GrapesJS exports its own placeholder
  SVG for an unset `image`, so four unchosen cards would ship four grey holes onto a wedding page.
  Hidden on rendered pages, left visible on the canvas — same detection and the same `env` gate the
  gift block already used for QRIS.
- **A `<figure>` is not focusable**, so the gallery's cards were unreachable by keyboard and the
  focus-restore-on-close had nothing to return focus *to*. That is what surfaced it. `tabindex="0"` +
  `role="button"` + Enter/Space, and the lightbox is now usable without a mouse.

**The gallery's real design problem was commercial, not technical.** A section containing a repeat
**can never be sold** (`assertNoCollections`), and a gallery is the single most sellable section in
the product. So it ships *static and sellable*, and the customer-driven version is a second panel
entry — `Galeri: <label>`, registered per repeater field with an image column — which is the *same
section* with a collection in its grid slot. The lightbox script cannot tell a static card from a
repeat row, and must not be able to. The agenda took the opposite trade knowingly: there is no useful
static schedule, so it owns a collection and accepts never being sellable.

**Adding roles to the map turned out not to be a one-line change.** A runtime block is placed as a
one-line type reference, so nothing in the AI pipeline discovers which content fields it binds to —
and the generator's own schema omits `repeater`, so a model could not declare an agenda even if it
knew to. Without a seeding step, every generated template would have shipped a heading over an empty
list. `RESERVED_FIELDS_FOR_TYPE` fixes it, and while wiring it up a **third** copy of the content-field
schema serializer turned up in `spec/assemble.ts` — one that dropped `fields` entirely, so an
assembler-declared repeater silently lost the column names every per-row resolver is keyed on.

**And the public pages were already wrong.** `/privacy-policy` claimed data reaches third parties in
"only three ways", which the pre-existing map and video blocks had already made false — a guest's
browser contacts Google and YouTube directly. There is now a fourth bullet, stating plainly that such
a party is **not a sub-processor** so Google is deliberately *not* on `/sub-processors` (that would
imply a DPA that does not exist). The new map block defaults to **click-to-load**, which makes the
claim checkable rather than merely careful: an e2e test asserts that opening a published invitation
issues no request to google.com at all.

Retired along the way: `srg-map-1`, which shipped an always-on Google embed and whose address could
not be bound. And a real bug in `slugFromPath`, shared by the wishes and RSVP blocks — it took the
*last* path segment, so on `/i/<slug>/preview` it returned `"preview"` and every request built from
it silently 404'd.

## 2026-08-14 · A repeat for layout, and a template item one click from deletion

Two requests, and the second named a bug that was already there.

**The repeat.** The only way to get one was to declare a repeater *content field* first, so there
was no way to express "this card, five times" as structure. `Columns` is not the same thing: it
gives N *independent* cells, where a repeat gives N copies of **one** item that all follow when you
edit it.

Three mechanisms were measured and two died. A literal `[{},{},{}]` as the `dataSource` yields
nothing — `listDataSourceItems` reads only `dataSource.path`, so no path means zero rows *and* a
`display:none` baked onto the template. `endIndex` cannot invent a count either; it is clamped by
`Math.min(actualItemCount - 1, …)`, so it only shrinks a window that already exists. What works is
`extend: "data-collection"` plus a `count` trait that **repoints the path** at a reserved `repeat`
source holding `n1 … n12` — arrays of that many empty objects, of which only `length` is ever read.

Extending rather than writing a fresh type is what buys the thing that matters: rows are symbol
instances of the template (`firstChild.clone({ symbol: true, symbolInv: true })`, GrapesJS's own
doing), so one edit reaches all four copies — measured 4/4 — with no symbol code of our own. It also
inherits the forced `droppable: false` and `toJSON → firstChild`, so a saved document is one template
plus a number rather than N copies.

A trap on the way in: **the `dataSources` init option alone does nothing.** Loading a `projectData`
with no `dataSources` key resets it, the path resolves to nothing, and every repeat renders a single
row — silently. The source has to be injected *into* `projectData`, which is what the existing
`guest` helpers already do, and stripped again on save because it is a constant.

**The item.** A `data-collection` holds exactly one `data-collection-item`; every row is a clone and
`toJSON` keeps only that first child. Delete it and the block is dead *permanently* —
`rebuildChildrenFromCollection` early-returns when `totalItems === children.length`, so zero of both
never self-heals and the next save emits `components: [undefined]`.

GrapesJS does defend it, with `removable: false, draggable: false` defaults. That was not enough
twice: `copyable` is **not** among them and inherits `true`, and — the real finding —
`setSubtreeLocked(root, false)` handed `{ draggable: true, removable: true, copyable: true }` to
every non-boundary descendant. The gallery's grid is deliberately unlocked, so the walk went straight
through it into the collection, and the block-lock button sits on every selection inside a block. One
click, and the template was deletable.

So the item is now the **one exception to the lock system**: `setSubtreeLocked` applies the lock
props in *both* directions while still descending, so the container is fixed and the row's contents
stay editable. That inconsistency is deliberate — elsewhere an unlock is a recoverable authoring
decision; here it is one click from an unrecoverable one. The regression is pinned, and verified by
reverting the fix and watching the test fail.

**And then it grew a second mode.** The same block binds to a data source, which makes it the *base*
of a repeater rather than a layout-only toy: drop one, style the item, bind it when a field exists.
The first attempt was a bespoke dropdown of declared repeater fields — built, and thrown away. It
could only ever offer `content`, and it was a *second* way to say "this comes from a data source"
when the product already had a bind button on every bindable trait. Riding that picker instead means
real data-source paths, so any source binds; and `bindOnly` makes the input read-only, which answers
the objection `repeat-blocks.ts` raised against a generic repeater control — an unresolvable field
name renders empty with no error anywhere — more strongly than the dropdown had, because there is no
text input to mistype into. Binding the row's children to columns needed no new code at all: the
picker already resolves an enclosing collection to a field and offers its columns; it just had to
stop comparing `type === "data-collection"`, which is now one shared set instead of three copies.

One more silent bug came out of that. Rewriting a descendant's binding when the source changes reads
`get("content")` in the obvious version — and that returns the **resolved value**, not the resolver,
so the code type-checked, ran, and rewrote nothing. `dataResolverWatchers.getValueOrResolver("props")`
is the way back to the definition. A test caught it, twice over: first the assertion, then the
implementation underneath it.

Three smaller things fell out. `isSubtreeLocked` had to *skip* collection items when reading, since
an item is always `draggable: false` and answering from one would make every repeat-bearing block
report "locked" for ever. `draggable` stayed `false` rather than becoming a selector — a selector
would correctly say "only inside a collection", but any truthy value re-enables the move button and
makes a locked subtree read as unlocked. And `assertNoCollections` had to name the new type
explicitly: it compared `type === "data-collection"` by string, and `srg-comp-repeat-1` *extends*
that type, so it would have become sellable **by accident** — sellable being wrong here for one of
the guard's two reasons (its `selectorsAdd` styling is still wiped at the second row) but not the
other (the reserved source is injected everywhere, so a buyer's path resolves fine).

## 2026-08-15 · Motion, and the rule that nothing may be hidden by CSS

Nothing in the product moved. The Style Manager offered raw `transition` and `transform` text
fields and no way to author a keyframe at all, which for an invitation builder is a conspicuous
hole — motion is most of what separates a template that feels expensive from one that feels like a
web form. The ask was Framer's model: a trigger, plus entering, loop and leaving animations,
adjustable.

Four constraints decided the shape before any of it was designed, and each ruled out the obvious
move. `data` is closed at the top level in three schemas at once and the zod save path strips
unknown keys *silently*, so a new `animations` key would have vanished on save with a 200. Tailwind
`animate-*` compiles from classes scraped out of rendered markup against a utilities-only entry, so
those classes work on the canvas and publish inert — the bug `tailwind-runtime.ts` exists to
prevent, wearing a new coat. Repeat rows are symbol clones sharing one attributes object, so
per-row configuration was never available. And a published page is injected with
`dangerouslySetInnerHTML`, which makes the failure mode of "an element held invisible until
something reveals it" not a plainer page but a **blank wedding invitation**, discovered by the
customer after they hit publish.

So animation is `data-anim-*` attributes on the component, one hand-authored stylesheet, and one
generic runtime — all three derived from the rendered markup at publish time, the same way Tailwind
already is, so a page that animates nothing ships byte-identical to before. The load-bearing
decision is that **nothing is hidden by static CSS**. An element waiting to enter is *paused at
frame 0 of its own entrance*, and only the runtime can put it there. No JavaScript therefore means
no hidden elements; and because animated values outrank normal declarations, a designer's
`#id { opacity: 1 }` cannot defeat the pending state either, which a plain `opacity: 0` rule
(specificity 0-1-0) would have lost to. It is asserted twice — as a regex over the emitted CSS, and
in a real browser with JavaScript switched off.

The panel is React rather than traits, and that turned out to be the cheaper option as well as the
better one: the trait manager is a hand-rolled switch with no slider, no grouping and no
conditional visibility, and traits would have had to be patched onto every registered type,
missing whatever the marketplace adds later. It also bought the thing that makes the sliders usable
— a debounced replay on the canvas after every change, because a duration you cannot see is a guess.

Four bugs came out of it, three of which passed every headless test first.

`removeAttributes` destroys `data-variable` resolvers. It reads the previous attributes through
`getAttributes()`, which *evaluates* them, and writes the literals back; `addAttributes` goes
through `dataResolverWatchers.getValueOrResolver` and is safe. Animating a block containing a
countdown would have unbound its date, permanently and silently. The fix is
`{ skipWatcherUpdates: true }`, and the test that caught it was written before the code.

The obvious way around that — `addAttributes({ key: undefined })` — looked correct everywhere it
could be measured headlessly. The key vanishes from `getAttributes()`, from `getHtml()` and from
the saved JSON, because `JSON.stringify` drops undefined values. It stays in the model, and
`ComponentView.updateAttributes` writes it to the canvas DOM as the literal string `"undefined"`.
That one was only visible by opening the editor and reading the element's attributes.

`requestAnimationFrame` does not fire in a tab that is not rendering, and an invitation opened from
a WhatsApp link very often lands in a background tab — so every `load`-triggered element stayed
invisible until the guest happened to focus it. There is a timer backstop now. The same class of
assumption applies to `animationend`, which the canvas replay had been trusting to un-hide the
element it had just hidden; it now caps itself at 4.5 s regardless, because the alternative is an
element stuck invisible in the editor.

And the canvas stylesheet was being appended to the iframe head on `canvas:frame:load`, which is
what the font picker does. It never survived: `FrameView.renderBody` rewrites the frame on every
render. `canvasCss` is the supported seam and needs no event handling at all.

One older thing got written down rather than fixed. Scripts inserted via `innerHTML` never execute,
so a client-side navigation into `/i/[slug]` runs none of them — true of the countdown, the gallery
and the RSVP form long before this, and harmless there. Animation is the first feature where it
would have been catastrophic instead of cosmetic, which is reason enough for it to stop being
folklore and become [a risk entry](./RISKS.md#scripts-client-nav).

Shipping this also let the accessibility page stop admitting that motion ignores
`prefers-reduced-motion` — it is now honoured in CSS and in the runtime's first statement. The
remaining gap, hand-written `transition` values from the Style Manager, is still stated there,
because it is still true.

## 2026-08-16 · The marketplace closes the one door that owes money

Per-item sales (`exclusive`) are switched off. Not because they are broken — they run on the same
manual-billing rails that already carry plans, teams and seats, and a purchase would complete
today — but because the money has nowhere to go afterwards. `/studio/earnings` is a report with no
wallet behind it, and nothing prices a plan-`included` use at all. A completed sale would leave the
platform holding a designer's 70% with no mechanism to forward it.

That reframed the whole question. The instinct was to remove `exclusive` from `LISTING_MODELS`,
which turns out to be the dangerous version: it costs a Postgres enum migration across three
collections plus their versioned `_v` mirrors, and it leaves the entitlement resolvers reading a
value they no longer expect. A resolver that stops recognising a model is one refactor away from
handing a paid design out for free. **A flag fails closed; a deletion fails open.** So
`MARKETPLACE_PAID_ITEMS` gates the two *write* paths — the three listing endpoints and
`purchaseProblem()` — and the resolvers are untouched, still answering `needs_purchase` for any
row listed before the pause ([ADR 0016](./decisions/0016-per-item-sales-closed-until-payouts.md)).

One thing the first draft got wrong. Reading through to the stored model to catch a designer
submitting `{status:'pending'}` on an already-priced row also blocked *converting* and *taking
down* that row — which is exactly the pre-deploy cleanup the change requires. The guard now refuses
naming the priced model and refuses advertising it, and leaves every way out open. The cleanup must
not need the shop reopened to perform it.

The larger finding was not the flag. **`included` was promising money too** — *"You earn a royalty
each time it is used"* — while included uses are counted and never valued. Closing `exclusive` and
leaving that copy would have swapped one unkeepable promise for another. So the sweep went wider
than the feature: the sale-model help text, step 4 of the public `for-designers` section (wrong in
both directions now — it once understated the marketplace, then overstated it), and the plan labels
that sold *"Jual template & blok"* on a Rp 149.000/year tier. `ensureSeedPlan` never modifies an
existing row, so on a live database that last one is an operator's job in Payload admin, and it is
on the deploy checklist as such.

That checklist gained two gates while this was being written, both promoted out of "known gaps to
accept knowingly": the [stored XSS on `contentValues`](./RISKS.md#content-values-unescaped), which
lets a customer run script in every guest's browser on our own origin, and
[`keys` having no access rule at all](./RISKS.md#keys-access). Neither is caused by this change.
Both are the sort of thing a launch checklist exists to stop, and neither was on it.

## 2026-08-16 · A block gets a face, and an upload finally outranks a screenshot

A block saved from the editor had no picture. Everywhere one was wanted — the sidebar tile, the
`/blocks` grid, the admin review queue, the public marketplace card — it drew a `ShapesIcon` or a
`placehold.co` "No preview yet". For a block that is worse than for a template, because a block has
no page of its own: the image *is* the listing.

The interesting part was how little was missing. `blocks.thumbnailAsset` existed. The save endpoint
already decoded a base64 canvas snapshot into a `media-thumbnails` row. `blocks.coverAsset` existed
and the listing validator already **required** one. Three things had simply never been connected.

**`save-block-dialog.tsx` sent `{ content: fragment }` and nothing else.** The live GrapesJS
`Component` was in scope and `htmlToBase64` already knew how to rasterise a subtree — the standalone
block editor had been minting thumbnails this way all along. So a block only had a picture if the
designer separately reopened it and saved, which is what the edit page's own empty state told them
to do. It now snapshots the selected element at save time, and *fails soft*: a canvas that will not
rasterise costs a picture, never the design.

**`coverAsset` had no UI at all.** `grep coverAsset apps/web` returned reads only. The listing
validator was demanding something no screen could supply — and packs, which have no canvas snapshot
to fall back on, were therefore **unlistable through the product**. One `CoverImageField` over the
existing `AssetBrowser` fixed all four collections. It is a near-twin of `form-input/asset-picker.tsx`
and deliberately not merged with it: that one stores `media.url`, because content-field values get
written straight into an `img src` by the headless renderer, while an upload relationship wants
`media.id`. Only one of those can be right per field.

**And the precedence was backwards.** `thumbnailAsset ?? coverAsset`, in the marketplace projection
and repeated inline in four panel screens. A designer who took the trouble to choose a shop image
would have watched a screenshot outrank it — the upload would have changed nothing visible, so the
field may as well not have existed. Cover now wins, stated once server-side in
`marketplace/projection.ts` and once in the panel's `utils/preview-image.ts`.

Invitations got the field too, for a different reason: not a shop window but the picture WhatsApp
draws when the link is pasted, which is how an invitation is actually delivered. That meant adding
`shareImageUrl` to the anonymous public endpoint — as a **derived path**, through the `augment` slot
rather than the field whitelist, so the populated `Media` row (owner, team, tags) never reaches an
anonymous caller. It carries no guest data, so an addressed `?to=` link and a bare one share one
image and the `noindex` on personalised links is untouched.

The remaining hole is now precisely one: a generated template still persists with neither image,
because the generator never opens an editor. Everything else either snapshots on save or has a
picker. That one needs a headless render — the piece nothing in the repo has yet.

## 2026-08-16 · An empty box you can see, and one that knows when to stay quiet

The editor's answer to an empty container was a single rule in `apps/web/public/editor-style.css`:
`[data-gjs-type]:empty:not(.empty):after` with a fixed sentence and `height: 100%`. It had never
really worked. `height: 100%` on a pseudo-element resolves against a parent with no intrinsic
height, so it measured **0px** — the label only ever appeared on boxes that were already tall. The
workaround was sitting two files away: `cellDefinition()` hardcoded `h-20` on every column cell, an
authoring fix that shipped 80px of phantom height into every published page.

`:empty` was also answering the wrong question. It is true of `<hr>`, `<br>`, `<img>`, and of every
spacer and background-only div, so all of them got the sentence and the only way out was an
undiscoverable `.empty` class. At three columns deep the canvas read as a wall of identical grey
paragraphs.

What the editors this is measured against — Webflow, Framer, Elementor, Notion — actually do is
narrower than "write something in the box": reserve space so the target is clickable, draw a
hairline rather than prose at rest, escalate to a label on hover or selection, light everything up
during a drag, and leave leaves alone. GrapesJS already ships the outline layer
(`.gjs-dashed *[data-gjs-highlightable]`, behind the Outline button), so the gap was only the
reserved height and a contextual label.

`PluginEmptyState` stamps `data-srg-empty="<copy>"` through `getEl().setAttribute` — **never**
`addClass` or `addAttributes`, the same discipline `Animation` keeps for `data-anim-state`. A model
write would land in the saved JSON, the published HTML, the SelectorManager and the undo stack: one
history entry per hover. The price of staying in the DOM is that `ComponentView.updateAttributes`
calls `__clearAttributes()`, which strips **every** attribute before re-applying the model's — so the
flush is a microtask, not a direct write, because the view listens to the same model change we do and
would otherwise erase us a moment later.

Two things only the browser could settle. **A `textnode`'s `getEl()` is a DOM `Text`** — connected,
element-shaped enough to pass an existence check, and with no `removeAttribute`, so it threw instead
of being skipped; the guard is `nodeType === 1`. And the first cut put the hairline on the
*collapsed* attribute, reasoning that a box with height needs no drawing. An empty grid cell
stretches to its filled sibling's height: tall, and still showing nothing at all. Height and
visibility are different questions, so the hairline moved to every empty target and `min-height`
stayed with the measured-short ones.

`h-20` is gone from new cells. Documents saved before this keep theirs — it was baked into the stored
class list at drop time and nothing migrates it.

---

## 2026-08-16 · A deck you flick through, and a class that only worked on the canvas

The format the market actually uses — each section filling the screen, one flick per section — was
the one layout the editor could not express. `Columns` and `Repeat` are both flow layout; nothing in
the package or the render path mentioned `scroll-snap`.

**Scroll snap is a self-contained scroll port and nothing else.** No serialized runtime, no observer,
no failsafe. `scroll-snap-type` and `scroll-snap-align` are CSS the browser already implements, with
momentum and accessibility handled better than a reimplementation would; the whole block is Tailwind
classes, so it works with scripts disabled and adds zero bytes to a guest on mobile data. One
`snapHeight` trait decides whether it is a full-screen deck (`h-dvh`, dropped as the only top-level
block) or an in-page carousel (`h-[Npx]`). The rejected alternative was a page-level snap mode, which
needed `html, body { overflow: hidden }` — impossible to scope, since the rendered markup is injected
into a `<div>` inside a Next page shared with every legal page and the watermark
([ADR 0017](./decisions/0017-a-snap-deck-is-a-self-contained-scroll-port.md)).

Three things only building it settled.

**Arbitrary-variant classes never reached a published page.** `hideScrollbar` needs
`[&::-webkit-scrollbar]:hidden`; `getHtml()` runs attribute values through `escapeAttrValue`, so it
serialised as `[&amp;::-webkit-scrollbar]:hidden`, which is not a valid arbitrary variant, and
Tailwind compiled *nothing* for it. The canvas was fine — the browser un-escapes while parsing and
the JIT reads the live DOM — so this was the exact canvas-versus-production divergence
`tailwind-runtime.ts` exists to kill, reappearing one level below it, and it silently applied to
every `[&>*]:gap-4` any designer had ever typed. The extractor now entity-decodes, and lives in
`packages/editor/src/render/` next to the renderer whose escaping it has to match. `&amp;` decodes
**last**, or `&amp;gt;` double-decodes to `>`.

**The container and the panel both write to a panel's class list**, which is only safe because their
families are disjoint — the port owns snap-stop and height, the panel owns its alignment. And the
port carries `h-*` while the panel carries `min-h-*`, never `h-full`: the canvas neutralises the port
to `height: auto` so panels stack and stay droppable, and `height: 100%` against an `auto` parent
resolves to `auto` and collapses every panel to nothing. The same split is what lets a panel grow and
scroll at 400% zoom instead of clipping.

**A permanent class set only in `defaults` is not permanent.** A node bringing its own
`attributes.class` replaces the type's default wholesale, and that is a legal generator shape. The
browser check caught it: a panel built that way published without `shrink-0`, so every panel shrank
to fit and the deck collapsed into one screen with nothing to scroll — and without `srg-snap-panel`,
so the canvas stylesheet and the port's `droppable` selector both stopped matching. Permanent classes
are re-asserted on every sync now.

`motion-reduce:snap-none` is always on and deliberately not a trait: mandatory snap is most hostile
to exactly the people who set that flag, and under reduced motion the deck degrades to an ordinary
scroller with every panel present, in order.

---

## 2026-08-16 · A splash that cannot trap anyone, and a gate that was already the right shape

The first seconds of a published invitation are a reflow. Designer faces come from the jsDelivr
fontsource CDN with `font-display: swap` and **no preload** — they are `@font-face` text inside the
page's one inline `<style>` — and photographs are plain `<img>` with no priority hints. So a guest
sees fallback type, then the real type, then the pictures. The conventional cover for that is a
splash, and there was none.

The interesting part was not building it. It was that **ADR 0015 forbids the obvious version.** Its
rule is *nothing may be hidden by CSS*, because a published page is injected with
`dangerouslySetInnerHTML` and an element hidden by something that can fail is a blank wedding
invitation, found by the customer after they publish. A loading screen cannot obey that literally —
hiding the page is the feature.

So it obeys the property instead of the rule, by moving the script to the other side of the
mechanism. **The overlay is ordinary markup that covers the page by existing, and the reveal is a
CSS animation.** No JavaScript is required to get the invitation back; a live runtime just makes it
happen sooner, disarming the CSS failsafe as its first act so the two never race. A timer would
have been the wrong tool for the failsafe, since a timer is JavaScript and JavaScript is what is
being insured against. The delay is derived rather than written down — the first draft wrote the JS
ceiling and the CSS failsafe by hand and set them equal, which would have let the stylesheet reveal
the page while the runtime still thought it was loading ([ADR 0018](./decisions/0018-the-loading-screen-is-markup-and-the-reveal-is-css.md)).

**The animation gate needed no change at all.** The plan had budgeted for widening it: `load`
entrances would otherwise burn unseen behind the splash. Reading the runtime showed it already
watches `.srg-dialog[data-open="true"]` subtree-wide for the cover block — and a loading screen is
the same kind of thing. Carrying that class and writing `data-open="false"` on dismissal was the
entire integration; nothing in the 695-line serialized runtime moved.

The browser caught the bug the unit tests could not. **The script is emitted before the markup it
governs**, so the first version's `querySelectorAll` found nothing, returned early, and never
armed — leaving the entrance behind it gated at `pending`, which is to say *invisible*, forever.
Not a lingering splash: lost content. The animation runtime solves this with a `MutationObserver`
because it must stamp elements as they are parsed; this one does not need to be eager at all, since
the overlay hides by existing, so it simply waits for the document. There is also now a ceiling
scheduled before the document is even parsed that re-queries at fire time, so a page whose setup
never ran still dismisses.

One cost is stated rather than hidden: a guest with JavaScript disabled looks at the splash for
fifteen seconds. Asserted in a real browser with `javaScriptEnabled: false`, along with the thing
that makes it acceptable — the content underneath was never hidden, only covered.

---

## 2026-08-17 · Illustrated motion, and a still that carries the page when the player will not

[ADR 0015](./decisions/0015-animation-is-attributes-and-one-stylesheet.md) gave the product motion
from a closed taxonomy — ten entrances, seven loops, four exits. What no arrangement of CSS
keyframes gives it is an *illustration*: a flying dove, an envelope that opens. That needs a
designed artwork with its own timeline, which means Lottie, which means the first third-party
runtime library this product has ever shipped to a guest.

**The poster is the feature, and the animation is the enhancement.** A published page is one
`dangerouslySetInnerHTML`, and a Lottie needs 46 KB of player fetched over the network — so this is
the one block whose artwork genuinely depends on JavaScript. It honours 0015's rule the way ADR
0018 taught: by inverting which side the script sits on. The still is ordinary markup, the runtime
only ever replaces it, and the single rule in the stylesheet that hides it is gated on a state
nothing but the runtime writes. A unit test asserts that every `opacity: 0` in the sheet carries
that gate; a browser with `javaScriptEnabled: false` asserts the outcome.

**`lottie_light`, because the full build evaluates the file.** A Lottie document can carry After
Effects expressions — strings the complete player runs as JavaScript, on our own origin, out of a
file somebody uploaded. The parser strips them at upload; the light build cannot execute them
regardless. Two locks, and the second does not depend on the first being perfect.

**Two access bugs, both found by writing the test rather than by reading the code.** Gating the
upload on `scope === 'platform'` looked sufficient — only an admin can set that field — but field
access runs *after* `beforeOperation`, so a member's `scope: 'platform'` passed the check, was
stripped a moment later, and their animation landed as an ordinary team asset. And Payload sets
`mimeType` from the **client's** `Content-Type` for any non-image while `file-type` cannot sniff
text formats, so `x.json` declared as `text/html` would have been stored and served as HTML from
the origin holding the session cookie. Both are closed by the same hook: it stores only the
re-serialised output of its own parser, under a mime type it pins, and it checks the role itself.

**The browser caught two more the unit suite could not.** `Component.find("[data-attr]")` does not
resolve a bare attribute selector against the model tree — it returns an empty array in silence, so
the poster never received its `src` even though the markup, the prop and the sync were all correct.
And the block's stylesheet ships only to published pages, so on the canvas it collapsed to a 17-pixel
sliver a designer could not select; it now rides `canvasCss` as the fifth sheet, the same
arrangement animation, the empty state, scroll snap and the loading screen already use.

**Curated, for now.** Only an administrator may add an animation, and only to the platform library
— the smallest untrusted-input surface for a format the parser has not yet met real files of.
Opening it up is deleting one condition.

## 2026-08-18 · A block you can look inside, without handing over the keys

Block locking made a block behave like one thing, and `groupChildren` made it *read* like one thing —
one Layers row instead of forty. What nobody checked is what happens to a block with no nested blocks
inside it. `groupChildren` returns `[]`, the chevron renders at `opacity-0`, and the row is a
permanent leaf. The cover block is eleven named components — Container, Audio, Backdrop, Background →
image, overlay, Content, Event, Addressed to → Guest name, Actions, Close Button — with no way in and
no way to see the layering at all.

**Two tiers, not one.** The chevron still opens a block to its nested-block summary, so the gift block
goes on reading as *Kado Digital → Rekening, Rekening* rather than the fifteen wrapper divs between
them. A double-click reveals the real child list. The recursion needed no special case: a revealed
block's internals are not boundaries, so `groupChildren` passes their children straight through, and a
nested block below stays one summary row until it is revealed in its own right.

**The unlock is the interesting half, and the answer was to not do it.** Drilling in should let you
re-order what is inside the block, and the obvious implementation — flip `draggable` back to true for
the duration — is the shape [`block-locking.md`](./features/block-locking.md) had already rejected
once: `avoidStore` keeps a change out of the undo stack but serialization writes whatever is in the
model, so making it deterministic means sealing six surfaces, one of which is `serializeBlock` — the
path a block takes to the marketplace. So the drill writes **nothing**. Two id sets in a `WeakMap`,
and the panel's own drag code softens exactly one verdict: a `CanMoveReason.SourceReject` whose source
and target resolve to the same drilled block. `Component.move()` never re-checks `draggable`, so that
is the entire mechanism, and the saved project came back byte-identical with three blocks drilled
([ADR 0020](./decisions/0020-a-drill-in-is-a-view-lens-not-an-unlock.md)).

**Reveal follows the canvas; drill never does.** `revealAncestors` runs on every `component:selected`,
which is a customer's ordinary click — so clicking a line of text inside the cover block now expands
the tree to it, and the lock is still holding. Had selection also drilled, the accident the lock exists
to prevent would have been one click away. That same handler closed a quiet inconsistency:
`LayerManager.componentChanged` was already setting `open: true` up the whole parent chain, so the
block row was being marked open while rendering no children — the panel disagreeing with the canvas
about what was selected.

The escape hatch that *does* write is now on the row too: a padlock with three states, so a transient
drill is never mistaken for a persisted unlock, and clicking it while drilled promotes one to the
other. Canvas dragging still needs that promotion — the narrowing this buys, stated plainly.
→ [ADR 0020](./decisions/0020-a-drill-in-is-a-view-lens-not-an-unlock.md) ·
[`features/block-locking.md`](./features/block-locking.md)

## 2026-08-18 · A price list with two terms, and a tab strip that showed nothing

`/pricing` had just been refactored from two stacked audience sections into a tab switch, and the
refactor shipped a page that rendered no prices. `<Tabs>` was given neither `value` nor
`defaultValue`, so Radix selected nothing; `TabsContent` renders only the active panel; the page was
a heading, a left-aligned strip and empty space until a visitor happened to click. The triggers were
mapped from the unfiltered `GROUPS` while the panels came from the non-empty `grouped`, so an
audience with no plans would have handed out a tab with nothing behind it.

**The real question was underneath it.** The business side was annual-only — Rp 1.490.000 as the
*entry* price for a designer tier — and the seed argued for that in a comment: no gateway, no
scheduler, so monthly means twelve transfers and twelve manual confirmations a year and a missed one
lapses a paying team through lazy expiry. Sound reasoning about the rails, and it was answering a
question nobody asked. Monthly went on sale as **a second plan row per tier** — same `name`, same
`features`, `interval` and price the only difference — which needed no column, no migration and no
new code path: `PLAN_INTERVALS` already had `monthly`, `INTERVAL_MONTHS` already bought one month,
`toPublicPlan` already published the field. Yearly is priced at ten months, and that ~17% is the
operational risk priced rather than a loyalty discount
([ADR 0021](./decisions/0021-monthly-terms-on-manual-billing.md)).

**Nothing renews, so the card has to say so.** "per month" beside a price is read everywhere else as
a card being charged on a schedule. Here it is a one-month term somebody re-transfers by hand, so
each subscription card carries the term note that says it lapses rather than renews — the same rule
that keeps the free tier's bullet off the word "RSVP".

**Two switches, no client state.** The term switch is a second *uncontrolled* `Tabs` nested in the
audience panel, not a `useState`. `@radix-ui/react-tabs` ships its own `"use client"`, so a strip
with a `defaultValue` and no handlers renders straight out of a server component; holding the chosen
term in React would have dragged the whole price list into the bundle to move one label. The savings
figure is derived from the pair rather than typed in — a hardcoded "save 17%" is a claim that
outlives the next re-price — and the pair is found by `name`, so a rename costs the label and never a
price. Enterprise is priced by conversation, belongs to no term, and is appended to both columns:
without that it would vanish on switching to Monthly, which reads as "not available monthly" about
the one tier whose terms are whatever was agreed.

The knock-on was two rows now reading "Profesional" in the upgrade flow and two reading "Agency" in
the create-team dialog, told apart only by a suffix on the far side of the row — on a paid decision.
Both now badge the term beside the name.

## 2026-08-18 · The affordance that outranked the designer

The cover block's scrim broke, and the way it broke was more interesting than the break. "Background
overlay" is a childless `div` with `absolute inset-0 bg-black/70` — it exists only to darken the
cover art behind the greeting. Childless, so the empty-block affordance claimed it; claimed, so
it was given `position: relative` to host the "Drop into …" label; positioned, so it left its
containing block, `inset-0` re-resolved against itself, and a 70%-black box dropped into normal flow
underneath the artwork.

The stylesheet had argued that declaration was safe *by construction* — "the host is empty by
definition and so has no descendants whose containing block could move." True, and beside the point:
`position` also decides how an element is placed **by its own parent**. That comment is now the
cautionary half of the docblock rather than its justification.

The mechanism underneath was not specificity, which is why nothing about the selector could have
fixed it. GrapesJS concatenates `canvasCss` into a single **unlayered** `<style>`; Tailwind's browser
build emits every utility inside `@layer utilities`; and an unlayered declaration beats a layered one
*regardless of specificity*. `[data-srg-empty]` was never competing with `.absolute` — it was
skipping the competition. The same origin had been quietly overriding `rounded-*` with the hairline's
`border-radius: 2px` and `min-h-*` with the collapsed helper's `min-height: 56px`; one root cause,
three symptoms, only one of them reported.

Figma, Framer and Wix don't have this problem because they never touch the element: editor chrome is
composited in a separate overlay layer from measured rects. Elementor doesn't either, from the other
direction — it injects a real placeholder *child*, so the container stops being empty and no property
on it needs overriding. Rebuilding on GrapesJS's own overlay layer (`.gjs-cv-tools`) was the faithful
port and too much machinery for this bug; reading `getComputedStyle().position` in the plugin's
existing measure pass was the cheap one, and it loses to Tailwind's asynchronous compile — the flush
is one `queueMicrotask` and always wins that race, so it would read `static` for an element whose
`.absolute` had not been generated yet and stamp a permanently wrong answer.

So the invariant went into the cascade instead: **an editor affordance loses to the designer, by
construction.** Colliding declarations moved into `@layer utilities` behind `:where()`, which puts
them below unlayered Style Manager CSS and at zero specificity against any real utility. Reusing
Tailwind's own layer names is the load-bearing part — a bespoke `@layer srg-affordance` is appended
*last*, the highest priority of all, whenever Tailwind's sheet happens to register first, which would
have reintroduced the same bug intermittently and untraceably. Paint-only rules stayed unlayered:
`outline` costs no layout, and an `outline-none` utility should not be able to switch the affordance
off entirely.

It also self-heals now. Before `.absolute` has been compiled there is nothing to lose to, so the
scrim collapses for a frame and snaps back when the utility lands — the failure mode the JS gate
would have made permanent.

The sweep for other instances found two more and no false positives: the wishes block's `<textarea>`,
which can hold markup but never a *component*, so `VOID_TAGS` grew to cover form controls; and the
Lottie poster, deliberately a bare `<img>` with no `src` so a poster-less block renders nothing, which
layering alone could not save because `[data-srg-lottie-poster]` sets `width`/`height` and so nothing
competed with the placeholder's `min-width`. That one took the opt-out in the selector itself. The
scrim took `droppable: false` — true independently of any affordance, visible in the Layers panel, and
unlike `data-srg-empty-ok` it is a component prop, so it never reaches published HTML. Already-saved
invitations keep the stale `empty` class either way, which is the real argument for fixing the
stylesheet rather than the definitions: [ADR 0022](./decisions/0022-an-editor-affordance-loses-the-cascade.md).


## The cover block became editable, by making its own escape hatch work

Setting a cover to open on load made it impossible to edit anything else. It was the one interactive
block whose `script` had **no `env === "editor"` branch**, so the canvas ran the production runtime:
`setOpen(initialValue)` — and `initialValue` defaults to `true` — pinned a `fixed inset-0 z-50` panel
over the whole frame, re-asserted it on every `rerender`, and bound `click`/`keydown` on the canvas
document. The workaround in use was the Layers eye toggle, and **that is worse than the bug**:
`LayerManager.setVisible` writes a persisted `display: none` CssComposer rule at `mediaText: ''`, so a
document saved while its cover was hidden publishes a cover hidden on every device.

The escape hatch already existed and was unreachable. `forceOpen` was built for exactly this and did
nothing, because the `env` sniff defaulted a missing `[data-env]` to `"production"` — which is
precisely the canvas — so `allowForceOpen` was always false. The fix is therefore smaller than it
looks: default the sniff to `"editor"`, and **split the two surfaces so neither can reach the other**.
`forceOpen` owns the canvas and is read only inside the editor branch, making it editor-only by
construction rather than by a boolean somebody can get wrong; `initialValue` owns the published page
and no longer touches the canvas at all. Closed on the canvas means invisible, not absent — the cover
keeps `fixed inset-0`, and its `data-[open=false]` variants are what let a designer work underneath
it, measured: a click where the next section sits lands on that section, not on the cover.

A first attempt went further and was thrown away. It unpinned the cover into the document flow with a
canvas stylesheet, the way the loading screen's sheet does, and deleted `forceOpen` as redundant —
which reads well and is wrong for this block. A loading screen has no state worth toggling; a cover
does, because a designer needs to see it *as an overlay* to lay it out against the page it covers.
It also meant a canvas sheet outranking the block's own Tailwind utilities, which
[ADR 0022](./decisions/0022-an-editor-affordance-loses-the-cascade.md) forbids, and the ADR drafted to
carve out an exception was withdrawn with it. The trait was the right answer, and it was already there.

Two more bugs fell out of the same file. The canvas cover sat at `data-open="true"`, and `anim:preview`
runs the *real* animation runtime, whose gate is `.srg-dialog[data-open="true"]` — so a cover silently
stamped every animated element on the page `pending`, i.e. invisible, waiting for a flip only a guest's
click could produce. Now that the gate follows a deliberate toggle rather than `initialValue`, showing
the cover reproduces what a guest sees before they open it, and unchecking it previews the page behind.
And the published cover shipped `data-open="false"` with the script flipping it on load — but GrapesJS
emits component scripts as one `<script>` *after* all the markup, so the guest saw the whole invitation
and then watched the cover fade in over it. The state moved into the markup, which meant the cover now
arrives open, which meant it needed the escape hatch the old accidental behaviour had given for free: a
`<noscript>` reveal, so a guest whose JavaScript never runs is not stranded behind a panel whose only
button is dead.

## Category presets: what a template starts with, owned by an admin

A designer creating a wedding template opened the Content Fields panel to an empty list and had to
invent the vocabulary by hand — which mattered more than it looked, because the seeded starter blocks
bind to `content.values.brideName` and friends, and a binding to an undeclared field resolves to empty
**with no error anywhere**. One designer's `bride_name` was a cover block that published blank and said
nothing about it.

So each event category now carries a default field set. The obvious shape — a hardcoded catalog in the
editor package — was rejected in favour of a `content-field-presets` collection: the hardcoded list
seeds it once and is never re-applied, so what ships is a starting point an admin owns rather than a
constant only a deploy can change. Rows are modelled as real Payload fields rather than one JSON blob,
so `isValidContentFieldName` runs in the admin form; the single exception is a repeater's sample rows,
which are N rows whose columns are defined by a sibling array and which the schema genuinely cannot
express. A `beforeChange` hook seeds a new template's project from the row for its category, guarded to
create-only and to an empty `data` so it can never clobber a generated project, and the panel gained an
"Add preset fields" action that skips every name already present — the `ensureAgendaField` rule, that a
designer who relabelled a field keeps their label.

One line nearly undid all of it. The hook writes `pages: []`, because `TemplateDataSchema` requires the
key, and the editor did `templateData?.pages || data.pages` — an empty array is truthy, so every seeded
template would have opened with no pages at all instead of the starter page.

The same change made the field dialog derive the name from the label as you type. The interesting part
is what tracks "the designer has taken over": not react-hook-form's `dirtyFields`, which `setValue`
also marks — so the autofill's own writes would have switched it off after the first keystroke — but a
ref set only from the name input's own `onChange`. Clearing the box hands control back, which is the
natural way to ask for the derivation again.

## A plain div, and the button that only worked once

The Layout category had three blocks and all three were opinionated — Columns reconciles cells
against a trait, Repeat renders one item N times, Scroll snap is a self-contained scroll port.
None of them was the thing a designer reaches for most: a container to group a few elements so
they can be positioned, styled or animated as a unit. So: a Box, and deliberately nothing else.
It carries **no classes at all**, because every class it could carry is an authoring
convenience paid for on every published page — the mistake the Columns cell's `h-20` already
made and had removed. The editor-side problem that height solved was already solved properly:
`PluginEmptyState` reserves the height from `canvasCss`, which is absent from the headless
render options, so an empty box is a clickable dashed target while you design and `<div></div>`
when you ship.

The block alone was not the feature. What a designer actually wants is *wrap what is already
there*, and with a bare block that means dropping an empty div and dragging each element into
it — a gesture GrapesJS makes hard at the best of times. Hence a **Wrap** button on the
selected component's toolbar, which re-parents rather than clones: `append` removes the model
from its old collection first, so the component id survives, and with it every style rule the
designer keyed on it. Cloning through `toJSON()` would have orphaned all of them silently —
identical markup, no styling.

**Clicking that button twice is what found the real bug.** GrapesJS marks a command active
*after* `run` returns — `Commands.active[id] = result` — and `isActive` is a `hasOwnProperty`
check, so the key lands whatever was returned. The next `runCommand` hits
`if (!this.isActive(id) || …)` and is swallowed without a word: the button stays on the
toolbar, the click is delivered, nothing happens. Calling `Commands.stop(id)` from inside `run`
— the obvious fix, and the one already in the codebase — cannot work, because `callRun` re-adds
the key on the very next line. The supported answer is `noStop: true`, which skips the
bookkeeping for what is honestly a one-shot action rather than a mode. **Save as block** and the
block **lock/unlock** padlock had been carrying that bug in production: each fired once per
editor session and then went quiet, which for the padlock meant a designer could unlock a block
and never lock it again.

A second, smaller version of the same lesson came out of the guard. `canWrapInBox` refuses
anything whose `draggable` restricts where it may live — a Columns cell declares
`.srg-layout-row`, and `LOCK_PROPS` sets `draggable: false` across a locked block's internals,
so one check enforces both the tree rules and the lock while still allowing a whole locked block
to be wrapped, which restructures nothing inside it. But an add-only `component:selected`
handler left the button in place after a lock, inert — the exact "a button that does nothing is
worse than no button" rule the guard exists to honour. The handler now takes the button off
again when the answer changes.

Undo was the assertion worth making in a real browser rather than reasoning about, and it needed
care to measure: the first attempt appended a component and wrapped it in the same tick, so
GrapesJS correctly undid both and it read as content loss. Wrapping something that was already
in the saved document, one Ctrl+Z restores the tree exactly and empties the undo stack — the
whole wrap is one cycle.

## 2026-08-19 · Viewports, a resizable canvas, and a design that can stay a phone

Three things, and the order matters because the first one made the other two possible.

**Every Style Manager edit had been written into a media query nobody has.** GrapesJS writes each
rule into `em.getCurrentMedia()` — `(<mediaCondition>: <the selected device's widthMedia>)` — the
stock condition is `max-width`, and the default device was `mobile-small` at `widthMedia: 599px`.
So every rule any designer had ever written was `@media (max-width: 599px)`: correct on the
375px canvas, silently absent for anyone on a laptop. Nothing was broken about the round-trip;
`styles[]`, block serialize/deserialize and `getCss` all carried it faithfully to a page where it
did not apply. The breakpoints are now mobile-first — `mediaCondition: "min-width"`, the phone
carrying no `widthMedia` at all, so the phone design is the unconditional base and tablet and
laptop are overrides on top. `normalizeLegacyMedia` promotes the one legacy query to base on
editor load, on the public render path and on block insert, which repairs already-published
documents without a migration.

**The viewport switcher had never been built.** The device list had been configured since the
editor was written, `CanvasViewport` had been listening for `device:select` the whole time, and
`EditorProps.viewports` existed as an override hook that nothing passed — but no UI ever called
`setDevice`, so the canvas was pinned to a phone and there was no laptop viewport at all. There
is now a segmented control in the top bar, and a fourth **Responsive** viewport whose frame is
fluid: because the canvas is a real iframe, dragging its width fires real media queries and
re-runs the Tailwind browser JIT inside the frame, so `md:` classes and the new `min-width` rules
both respond live.

**A design can now decide to stay a phone.** Mobile-frame mode holds the invitation in a centred
column with a decorative backdrop filling the rest of a wide window — the shape most invitation
vendors ship, and the thing that lets a designer author only the mobile design and still have a
defensible desktop page. The whole stylesheet sits behind `min-width: 768px`, so a framed page on
a phone is byte-identical to a responsive one.

*Worth remembering, four things:*

- **The mode lives on the wrapper, and `invitation-from-template.ts` is why.** Starting an
  invitation copies `template.data` and nothing else — not `meta`, not any other column. A layout
  mode kept beside the project rather than inside it would be lost at the only moment that
  matters. On the wrapper it copies for free, needs no API schema change, and arrives on the
  published page by itself: `ComponentWrapper.toHTML` emits the wrapper as the outer element.
- **`contain: paint` is the whole trick.** The cover block and the loading screen are both
  `position: fixed; inset: 0`. Without a containing block, a framed page on a laptop is a 430px
  column of invitation with a cover spread across the entire screen behind it — exactly the broken
  look the mode exists to prevent. One declaration makes the column the containing block *and*
  clips to its rounded box. Measured in a browser: the cover comes out 415px wide at x=425 in a
  1280px viewport, not 1280.
- **The canvas does not get the wrapper's attributes for free.** On a published page they ride
  along; in the editor the wrapper renders into the frame `<body>` without reflecting them, so
  `data-srg-layout` never appeared there and every rule keyed on it matched nothing. The canvas
  showed no frame at all until the plugin stamped it by hand.
- **`margin-inline: auto` is structure, not decoration.** Put in `@layer utilities` behind
  `:where()` per ADR 0022, the column rendered hard against the left edge — the Tailwind browser
  build emits its preflight *unlayered*, so `body { margin: 0 }` outranked a layered rule however
  the layers were ordered. `width` survived the same rule only because preflight does not set one.
  ADR 0022's instinct is right; the line between "a designer might override this" and "losing this
  unframes the thing" is where the judgement lives.

Two smaller ones, both from wrapping a `ToggleGroupItem` in a `TooltipTrigger asChild`: the two
primitives collapse onto one `<button>`, and the tooltip's `data-state="closed"` lands last — so
`data-[state=on]` never paints and the switcher changed the canvas without ever showing which
viewport you were on. The roving-focus tab stop is lost in the same collapse, leaving every item
at `tabIndex: -1` and the group unreachable by keyboard. Styling from `aria-checked` and setting
one tab stop by hand fixes both, and has the side benefit that the visual state and the announced
state are provably the same attribute.

## The splash you could not see, and the audio you could not assign

Five defects, all sitting on the seam between what the editor shows and what a guest gets.

**The loading screen could not be designed as an overlay.** `LOADER_CANVAS_CSS` unpinned it
unconditionally, so it sat in normal flow at the bottom of the document — and a splash is designed
*against the page it covers*. A scrim, a translucency, a wordmark over a photograph: none of them
can be judged that way. ADR 0018 had argued against a preview toggle, and the argument was sound
about a different question. It read "preview" as *play the dismissal*, which is indeed nothing to
look at. Nobody was asking for that. They were asking to see it pinned, which is exactly what the
cover block's `forceOpen` had been doing for months two files away.

The mechanism could not be copied though. The cover previews through a component `script`, and
GrapesJS emits those as one `<script>` after all the markup — routing around that channel is the
whole reason the loader's runtime rides the pre-markup seam. So the trait writes a prop and an
editor-only plugin stamps `data-srg-loader-preview` straight onto the DOM element, EmptyState-style,
where it cannot reach the saved project, the published HTML or the undo stack. → ADR 0024.

**One deliberate exception to ADR 0022,** and it is worth stating because the next reader will want
to fix it: the canvas sheet stays unlayered with `!important`. Rule 1 is about affordances drawn
over a designer's work. This sheet is a *mirror of a published stylesheet* that itself pins
unlayered, and a zero-specificity mirror would lose to a stray `relative` and show a preview of
something the published page will not do.

**Three overlays, two z-indexes, and a tie.** The cover was `z-50`, the gallery lightbox was `z-50`,
and the loading screen was `z-index: 60` in a stylesheet the cover's author never opens. Which of
the first two painted on top was decided by where a designer happened to drop a block. They are one
scale now, in `overlay/layers.ts`, with the argument written down: a splash hides everything
including a cover, a cover gates content, a lightbox *is* content.

**And a cascade bug found on the way.** `loader-css.ts` declared `display: flex; align-items:
center; justify-content: center` — duplicated from the overlay's own Tailwind classes — and that
sheet is concatenated *after* the project's CSS into one unlayered `<style>`. So a designer who
recentred the splash in the Style Manager was overruled on the published page and nowhere else.
Deleting three lines changes nothing about an untouched splash and hands the cascade back.

**Background music could not be assigned by any route.** The cover's audio node was
`{ tagName: "video", … }` with no `type`, so GrapesJS resolved it to the *default* component, whose
traits are `id` and `title` — there was no `src` field anywhere. The asset sidebar's click-to-apply
was gated on `is("image")` and ignored it silently. And `asset-provider.tsx` refused an audio file
dropped on the canvas with a toast telling the user to select that exact layer and click a file,
which did nothing. The instruction, the gate and the missing type had each been individually
reasonable and together they made a documented feature unreachable.

It is a real `video` component with `provider: "so"` now, and a **Plays as** trait — audio only,
video, video with sound — that decides both the visibility and which asset kinds the picker offers.
One node covers background music and background film, and re-pointing it at a video is a dropdown
rather than a rebuild. It also stopped shipping a hardcoded `placeholder.guru` URL into every new
cover.

**A premise worth checking before building on it.** The plan assumed a self-hosted video loses its
`src` headlessly, the same way an embed does — the failure `PluginVideoEmbed` exists to repair. A
five-line probe said otherwise: `ComponentVideo` inherits `ComponentImage.getAttrToHTML`, which
reads `getSrcResult()`, so `<video src>` publishes fine. The plugin's own docblock had said so all
along. The canvas *was* wrong for a bound one — `ComponentVideoView.updateSrc` assigns the raw prop,
so a resolver stringified to `[object Object]` — which is a much smaller fix than the one that was
scoped.

**Video became uploadable, at 10 MB.** It had been refused, and the four objections were recorded
carefully. Two are about bytes and shrink with the number; two are about transcoding, which is only
needed because the file was assumed to be 100 MB. At 10 MB with no transcode the request is a
different request. What the cap does *not* answer is written down as three risks rather than
implied away: there is still no CDN, the plan limits were sized for images, and — unlike an image —
**nothing strips metadata from a video**, because nothing re-encodes it. → ADR 0025.

That last one changed a public page. `/security` claimed uploads were "restricted by MIME type to
images and audio", which had just become false, and its metadata paragraph was scoped to images in a
way a reader would reasonably generalise. Both are corrected, and the asymmetry is now stated
outright rather than left to inference.

## 2026-08-20 · One video, two shapes and two sources

A designer picked an mp4 through *Choose file*, saw it on the canvas, and published a YouTube URL
inside a `<video>` element — which cannot play one, so the clip was simply gone. Two causes, one
seam each.

The source was written to `attributes.src` rather than the model's `src` prop, which reads as a
harmless duplicate. GrapesJS resolves the two in *opposite* directions: `getAttrToHTML` reads the
prop, so within a session the prop wins; `ComponentImage`'s constructor copies the attribute *over*
the prop, so on reload the attribute wins. The Video block defaults to `provider: "ytnc"`, so
dropping it seeded an embed URL into the attribute before anyone touched a trait, and switching to
self-hosted left that seed behind to overwrite the file. Same trap as the bound-image "poisoned
mirror" — and the repair has the same constraint: it can only run on the JSON, before
`grapesjs.init`, because once the `Component` exists the file is already gone.

The shape came from the *view*. Core pins `ComponentVideoView.tagName` to `'div'` and appends the
media element inside, while the model's `tagName` — all a published page reads — is `iframe` or
`video`. So the designer's classes sat on a wrapper in the editor and on the element itself once
published, and any Tailwind selector across that boundary matched in one surface only. The canvas is
what changed rather than the published page, because the alternative breaks the cover's background
music: its runtime does `querySelector(".media-player").play()`, and a wrapper hands it a `<div>`. →
ADR 0026.

**Two smaller things fell out, and one was introduced and caught.** Vimeo's `color` fed the URL
builder with no listener watching it, so the canvas repainted while the saved URL kept the old value.
The `poster` trait is attribute-backed and had been landing on the wrapper, so it now reaches the
`<video>` for the first time. And the provider switch has to rebuild the element, where a
`updateAttributes` that should have been `renderAttributes` stripped `class` and silently deselected
the component being edited — found by asserting the canvas DOM inside `iframe.gjs-frame`, which is
the only place any of this is observable.

## 2026-08-20 · Autoplay was one attribute short, in two different spellings

A background video on a real template had **Autoplay ticked and never played**. The published tag was
`<video … loop autoplay>` with no `muted`, and no browser autoplays audible media — so `autoplay`
alone is not a weaker version of autoplay, it is nothing at all.

**The trait panel was already telling the truth to nobody.** `MEDIA_MODE_PRESET.video` says
`muted: true`, and the mode is literally labelled *"Video (muted loop)"*. But the preset is applied
only when a designer **switches** the mode — deliberately, because re-deriving it on load would undo
their own edits — and `video` is the *default* mode. So the one person the preset never reaches is the
person who accepted the default and ticked Autoplay by hand. The panel claimed a muted loop while the
model was unmuted, and the browser sided with the model. `muted` is set on the model now, not derived
at serialization: deriving it would have shipped a muted page while the checkbox still read off, which
is ADR 0026's own bug one layer up.

**The same bug had a second spelling.** A test written to assert that embeds were *unaffected* failed
instead, and it was right to: `getYoutubeSrc` reads the same `muted` prop to decide whether to write
`&mute=1`, so an embed with autoplay saved `?&autoplay=1` and YouTube refused it exactly as a
`<video>` would. The coupling is the browser's, so it belongs to all four providers.

**And two attributes that were never written at all.** `playsinline`, without which iOS Safari refuses
*inline* playback and takes over the screen — so a muted background loop does not run on an iPhone,
which is the whole audience. And `allow="autoplay"` on an embed frame: Chrome's default allowlist for
that permission is `self`, so `&autoplay=1` in a cross-origin iframe is inert unless the page delegates
it, and there is no `Permissions-Policy` header anywhere in the app. The URL parameter had been
written, saved and published correctly for months without ever being able to do anything.

**Worth recording how this was checked**, because the first attempt said the opposite. Injecting the
markup into an already-open page reported that the *unmuted* video played and the muted one did not —
an artefact of a browser profile with media engagement built up on `localhost` plus a reused page. In
a fresh context with the video present at parse time, the answer inverted and was unambiguous:
`autoplay` alone is paused at `readyState: 4` — fully loaded, and refused — while `autoplay muted`
plays. `playsinline` stays unverified here on purpose: Chromium's iPhone emulation is not WebKit, and
saying otherwise would be claiming a test that does not exist.

## 2026-08-20 · Free positioning, and the setter that looked view-only

Designer mode: a top-bar toggle that lets a designer drag a positioned element anywhere, in the two
editors designers actually use. The feature is small. Getting there meant declining GrapesJS's own
API for it, twice.

**`setDragMode` serialises, and nothing in the stack would have said so.** It is
`set('dmode', value)`, and `dmode` is a Component default of `''` — so `getChangedProps`, which is
what `avoidDefaults: true` runs, keeps it, because it deletes only props whose value *equals* the
default. `toJSON` explicitly deletes `toolbar`, `traits`, `status`, `open` and `delegate`. Not
`dmode`. It would have been saved into `projectData`, copied into every invitation started from the
template, and carried into the marketplace by `serializeBlock`. Nothing rejects it: `templates.data`
is `array<object>`, the block endpoint is `z.record(z.string(), z.any())`, and `validate-project.ts`
only checks the seven top-level keys. The bug it would have shipped is a customer's invitation
free-dragging components months later with no UI anywhere saying why — no error, no failing test,
no reviewer catching it. **A setter with no `set` in its name and a boolean-looking value turned out
to be a document write.**

What replaced it is cheaper anyway. `CommandAbstract.callRun` fires `command:run:before:<id>` with
*the same options object* it then passes to `run`, and `tlb-move` reads
`opts.mode || target.get('dmode') || em.get('dmode')` — so setting `options.mode` in that hook
grants free drag for exactly one gesture, writes nothing, and covers both entry points at once.
Which mattered: there are two. The toolbar handle in `.gjs-cv-tools`, and a native `dragstart` on
the element itself, because `ComponentView` stamps `draggable="true"` on everything it considers
movable. An earlier design gated the toolbar button and would have left the second path in flow mode.

**The gate could not use `getStyle()`, and that is the more interesting finding.** It returns the
`#id` CssComposer rule for the selected device and nothing else — no classes, no cascade. Almost
nothing in this codebase gets `position` that way: the cover root is `fixed inset-0`, its container,
backdrop and overlay are `absolute inset-0`, the Location map and the Lottie stage and the splash
are all positioned by a class or a sheet. A gate on the rule would have refused every element the
feature exists for, and would have refused anything positioned at base the moment you switched to
Tablet. So it reads `getComputedStyle`, which ADR 0022 rejected — for a *load-time* stamp racing
Tailwind's async compile. On mousedown, long after that compile settles, it is a different question;
the ADR now says so explicitly, because the two look identical from a distance.

**Then the command had to be disarmed.** `CommandComponentDrag.onStart` writes
`{ position: 'absolute', width: '<measured>px', height: '<measured>px' }` whenever it finds a
non-absolute element. The project stylesheet is *unlayered* while Tailwind sits in
`@layer utilities`, so a frozen `#id{width:320px}` outranks `w-xs`, `size-full` and every `md:`
override — on the canvas *and* the published page, at every viewport, permanently. One drag of a
`fixed` element was enough to do that. Its `getPosition` was a second trap: it parses the `#id`
rule at the current media and yields `(0, 0)` when there is none, so the commonest gesture — free
an element, drag it — teleported it to its containing block's corner. Both are replaced through
`opts.dragger`, which `run` merges *over* its own config; `run` computes the snap guides itself
beforehand, so overriding `onStart` costs no snapping. Removing those writes also made Escape
work, since `Dragger.stop` only ever restored `left`/`top`.

**The refusals took as long as the feature.** `fixed`, because the framed layout's `contain: paint`
gives it one containing block above 768px and another below, so a single coordinate pair means two
places — and because the only `fixed inset-0` elements here are the cover and the splash. The fluid
viewport, because it carries `widthMedia: ""` on purpose, so a drag there writes the *phone's* base
rule using coordinates measured at whatever width the resizer happened to sit at. Anything inside a
repeat, because `repeat-row-ids.ts` mirrors every `#id` rule onto each row and one dragged position
would stack all N rows on one spot. And the loading screen by name, because `loader-canvas-css.ts`
asserts its position with `!important` while the published sheet does not — so a drag would appear
to do nothing in the editor and quietly stop the splash being an overlay for guests. That last one
generalises into a rule worth keeping: **wherever a canvas sheet asserts `position` with
`!important`, the element is not draggable, because the editor cannot show you what you did.**

Percentages rather than pixels, because the *Free position* action gives the parent an
`aspect-ratio` when pulling the child out of flow would leave it with no height of its own. A
proportional frame means a percentage means the same thing at every width — which is the cheap half
of what Figma calls constraints and Wix Studio calls docking. The expensive half, per-axis anchors,
is deferred; but one option in it is already closed off. Centring must not use
`transform: translateX(-50%)`, because every animation preset's keyframes end at `transform: none`
with `animation-fill-mode: both`, so an animated centred element would sit half its own width off
centre forever. `left: 0; right: 0; margin-inline: auto` does the same job and collides with
nothing.

## 2026-08-20 · Naming what you built, and sorting what you asked for

Two panels had the same shape of gap: they showed you a list you could not arrange in the way you
actually think about it.

**The Layers tree could not be renamed.** GrapesJS' `getName()` walks `custom-name` → `name` → tag →
type, and only the *first* of those is authorable — `Layers.setName` writes it, and nothing in the
panel ever called that. So a hand-built cover read *Div, Div, Div, Image, Div*, and the only way to
tell two of them apart was to click each one and watch the canvas. Now the row carries a pencil, and
the box opens **prefilled with the name already shown**, derived or not.

That prefill is why `renameLayer` is a function rather than a call site. Typing the derived name back
is treated as a **reset**, not an override — otherwise opening the box on "Cover" and pressing Enter
would freeze the string "Cover" into the document, and it would go on saying "Cover" after the
component's type changed underneath it. Clearing the box is the same reset, and it `unset`s rather
than writing `""`, because `custom-name` is not one of `Component`'s defaults: `avoidDefaults` cannot
strip an empty one, so it would ride into `invitations.data` and — through `serializeBlock` — into
every block sold on the marketplace, one dead key per node anyone ever opened the box on.

One thing does not work, and is written down rather than implied away: **Cmd+Z does not take a name
back**. GrapesJS' undo restores a component by `set`-ing its previous attributes and never unsets, so
an attribute that did not exist before the change cannot be removed again. The inverse gesture is the
box itself — clearing it reaches the same end state — and that is what the docstring says.

The other half was keeping the rename out of the drag machinery. The tree sorts on raw pointer events
from its container, and a swipe to select text in an input is indistinguishable from the start of a
re-order; the input stops `pointerdown`/`move`/`up` at itself, and `keydown` too, since Backspace is
bound to `core:component-delete`. Escape marks the pending blur void rather than racing to restore
the input's value, because blur *is* the commit — that is what makes clicking away elsewhere in the
panel save instead of silently discarding.

**Content Fields could only be re-ordered one click at a time.** Field order is the order of the
customer's form, so arranging it is real authoring work, and it was two arrow buttons per row. It now
drags — and has a second view, because the list a designer arranges and the list a customer *meets*
were not the same list: grouped by `field.group`, through the same `groupContentFields` the customer's
form and the Sample tab already share.

Grouping made the drag worth more than a re-order. A drag between two headings **re-homes** the field,
so sorting the form and sorting it into sections became one gesture — which is why the provider's
write primitive is the whole list (`reorder(placements)`) rather than "move this one up": order and
`group` land in a single commit, one undo step, one `syncRepeatBlocks` run. `group` is tri-state in
`placeField` for a reason a two-state version cannot express — *absent* keeps the field where it
lives, `null` clears it — and squashing them would make a drag into the ungrouped bucket a silent
no-op.

The arrows stayed, in the row menu, because HTML5 drag and drop reaches neither the keyboard nor a
one-place nudge. Grouped, they are confined to the field's own section: one step up out of the top of
a section would drop a field among another section's rows *without joining it*, the view would
re-group it straight back, and the click would read as broken. At a section edge the arrow is simply
disabled, which is honest — the drag is how you change sections. Grouped-or-flat is a `localStorage`
preference, for the reason the canvas width is: it is how one designer wants to look at the list, not
a fact about the template.

## 2026-08-20 · A right-click that offers only what will work

The rename box shipped with one way in — a pencil that appears on hover — and that is the wrong
number for a gesture this common. Double-click is what every layers panel in the world binds it to,
Enter is what a keyboard reaches for, and a right-click is where anyone looks for *everything else*.
So: three ways in, and a context menu holding the actions that were previously scattered across a
canvas toolbar, two hover icons and a double-click.

**Double-click had to be split, and the split is the interesting part.** On a block it drills, and
that is not up for negotiation: [ADR 0020](./decisions/0020-a-drill-in-is-a-view-lens-not-an-unlock.md)
makes the drill "a gesture nobody performs by accident" the entire reason a customer's session cannot
unlock a block, so moving it to a single click — or letting rename steal it — would give that away.
On everything else, the divs and headings a designer actually needs to tell apart, nothing was bound
to it. A block is renamed with F2 or from the menu instead, which is the second reason both exist.
F2 and Enter are bound **on the row**, not as GrapesJS keymaps: a global Enter fires while someone is
typing in the Style manager, and a global F2 fires with the canvas focused and renames whatever the
panel happens to be showing. Making the row focusable for that also made the tree keyboard-reachable
for the first time.

**The menu's whole design is which items it does not show.** `layerActions` reads the same
`removable` / `copyable` / `draggable` flags GrapesJS' own toolbar consults and `LOCK_PROPS` writes,
so a repeat's template item is never offered *Delete* — the one deletion that is unrecoverable
([ADR 0014](./decisions/0014-a-repeat-template-item-is-never-unlockable.md)) — a locked block's
internals get no *Duplicate* and no *Wrap in box*, and the page wrapper gets none of the four. The
alternative is an item that logs a warning and does nothing, which the toolbar rule already rejected:
*a button that does nothing is worse than no button*. Reading the flags rather than re-deriving them
is what makes a block bought locked from the marketplace answer correctly without this file knowing
the marketplace exists. Two things follow the toolbar exactly: *Unlock structure* resolves **upward**,
so right-clicking the heading you have just found you cannot move offers the key to the block holding
it; and opening the menu **selects the row**, because `tlb-clone` is `core:copy` + `core:paste` and
both read the selection — a menu that skipped that would duplicate whatever was selected before.

**Radix taught us two small things.** The items live in their own component inside
`ContextMenuContent`, which Radix mounts only while the menu is open — so `layerActions` is asked at
open time rather than answering from whenever the row last rendered, and `Components.canMove` is not
run forty times to draw a panel nobody has right-clicked. And a trigger cannot sit on the row itself:
`Item` spreads incoming props *after* its own `data-slot="item"`, so `asChild` on it silently renames
the slot to `context-menu-trigger` and takes the row out of range of any `[data-slot=item]` selector
written later. Nothing styles that slot today, which is exactly why it would have been found the hard
way. A `display: contents` wrapper takes the trigger instead, and in the Content Fields list the
draggable wrapper already there does the same job.

Content Fields got the same right-click, and its four actions are now **declared once and rendered
twice** — as the row's `⋯` menu and as its context menu. Radix's dropdown and context primitives are
different component trees, so shared JSX is not available and two hand-written copies is the drift
this repo keeps warning about: the one that gets a new item, and the one that quietly does not. A
plain array of `{ label, icon, disabled, run }` is rendered by both, and `stepField` returning `null`
is still both "there is nowhere to go" and the arrow's disabled state.

## 2026-08-21 · Chrome that stopped chasing the cursor

GrapesJS draws its editor chrome next to the thing it is about: a name badge beside whatever you
hover, a toolbar of up to eight buttons above whatever you select. On a 375 px phone frame that
toolbar is routinely wider than the element it decorates, it covers the element above it, and after
every click it is somewhere new. Right-click did nothing at all.

Both are now gone — `showToolbar: false`, `customSpots: { hover: true }` — and what they carried
lives in two fixed places: a **docked bar above the frame** (icon · name · ancestor breadcrumb ·
actions) and a **right-click menu** on the canvas.

**The docked shape is the whole argument.** The obvious build is an overlay compositing chrome over
the frame from measured rects, which is what Figma, Framer and Wix actually do — and which this repo
had already refused twice, in [ADR 0022](./decisions/0022-an-editor-affordance-loses-the-cascade.md)
and again in [ADR 0027](./decisions/0027-free-drag-is-a-gesture-not-a-component-property.md), on the
grounds of per-node rect tracking and scroll synchronisation. A bar in a fixed slot measures nothing
at all, so it delivers what the overlay would have without reopening either decision. It also cannot
cover the design, and cannot leak into a canvas-derived thumbnail.
[ADR 0028](./decisions/0028-canvas-chrome-is-one-docked-indicator.md) states the positive form of the
same rule: chrome that cannot be placed without measuring the design belongs outside the frame, or
does not ship.

**What it costs is distance**, and it is only affordable because the right-click menu is the near
surface carrying the same actions. A docked bar *without* one would be a worse editor than the
toolbar it replaced. So the vocabulary was collapsed first: `components/ComponentMenu/` now owns one
descriptor list, rendered by four surfaces — the Layers row, the canvas menu, the indicator's `⋯`
and the content-field row — through a `primitives` object, because Radix's context and dropdown
menus are different component trees and shared JSX is not on offer. The refusal rules moved with it,
so a repeat's template item is still never offered *Delete* and a locked block's internals still get
no *Duplicate*, from any of the four.

**Losing the toolbar loses the move handle, and that turned out to be free.** `ComponentView` binds
`dragstart` on every element it stamps `draggable="true"`, so components are dragged directly —
which designer mode had already been implying by giving free elements `cursor: move`. The
free-position e2e was the proof and it was the one thing that could have stopped the change: its
drag now grabs the element instead of a handle, and all six of its cases pass. A *Move* button was
considered and rejected — `tlb-move` without a `dragstart` event falls through to
`initSorterFromModels`, a pointer-following sorter started from a button outside the iframe.

**Four things about the canvas menu were each a bug before they were a design.**

*The request cannot live in React state.* `Layout` builds its `renderToCanvas` renderer inside a
`useMemo` keyed on the editor context value, and that value changes on every selection — so React
unmounts and remounts every canvas overlay, and a right-click *selects*. The instance that received
the event was never the instance that rendered; the menu set its state and vanished. It lives in a
`WeakMap` keyed on the editor now, the same shape `drill.ts` uses, and the view reads it on mount.
For the same reason an action clears the request *before* running, or the remount reopens the menu
over whatever just happened.

*The RTE guard has to ask the DOM.* `editor.getEditing()` looks like the right question and is
unreliable in both directions around a right-click, because `disableEditing` is `async`: stale for a
task after editing ends, and already cleared by the time `contextmenu` fires after the right-button
`mousedown`. That second case is not theoretical — the menu opened over live editable text until the
guard started reading `contenteditable`, which is the same signal the browser itself reads to decide
whether to offer spellcheck.

*The canvas is not 1:1.* `CanvasViewport` fits every fixed device, so a 390 px Mobile frame is drawn
at about 0.76 and panned. Deriving the factor from `frameRect.width / frameEl.offsetWidth` folds in
both without knowing how either is implemented — the menu lands within a pixel of the cursor.

*Element → component already existed.* `Utils.helpers.getComponentModel` plus a `parentNode` climb is
what core's own click-select uses, so the menu and a left-click cannot disagree about what was hit.
A hand-rolled downward walk would have been a second implementation of selection targeting; it is
pinned by a canary test instead, since `Utils.helpers` is a typed bag rather than documented API.

One old entry got better and one got worse-looking but honest.
[`{#unlock-stale-toolbar}`](./RISKS.md#unlock-stale-toolbar) is half fixed — there is no stale
toolbar left, and the recorded blocker for the other half ("rebuilding a toolbar interacts with the
two plugins that append to it") is gone with the appends. [`{#embed-not-clickable}`](./RISKS.md#embed-not-clickable)
keeps its headline, but an embed's parent is now reachable from the breadcrumb rather than only from
the Layers tree.
→ [ADR 0028](./decisions/0028-canvas-chrome-is-one-docked-indicator.md) ·
[`features/canvas-chrome.md`](./features/canvas-chrome.md)

## 2026-08-21 · A handle worth having, and a drag that waits to be asked

ADR 0028 removed the floating toolbar the day before, and the move handle went with it. That was
right for an eight-button bar that occluded the design and duplicated a menu, and it cost two things
that only show up in use: nothing said which of the two drags an element would do, and **a child was
one slipped pointer from being dragged.**

That second one is worth stating precisely, because it is not obvious from the code.
`ComponentView` stamps `draggable="true"` on every element and binds `dragstart` — and
`CommandSelectComponent` selects on **`click`**, which fires *after* `dragstart`. So a drag could
begin on an element the user had never selected, could not see a handle for, and may only have meant
to click. It is the exact accident block locking exists to prevent, reappearing everywhere a block
is not.

**The fix is that a drag now waits to be asked.** A `dragstart` on anything outside the current
selection is aborted, so an unmeant drag moves nothing; moving something is two deliberate gestures,
select then drag. Getting the *scope* of that promise right took two tries in the browser. The first
version also selected the target, so that "first press selects, second moves" would be literally
true — and it does not survive contact: a drag ends with a `click` whose target is the common
ancestor of the mousedown and the mouseup, so the browser re-selected an ancestor a moment later.
Measured, the wrapper ended up selected. Keeping it would have meant suppressing a click the browser
is right to send, to win a race for a selection the user gets by clicking anyway. So the guarantee
is the narrow one it can actually keep. Aborting costs nothing —
and it is two lines, in the same `command:run:before:tlb-move` hook designer mode already uses.
`callRun` hands that hook the *same* options object it is about to pass to `run`, and honours
`options.abort`, so nothing is written to a component: no model events, no undo entries, nothing
serialised. A canary test pins both behaviours, because neither is public API.

The same hook got the other half of the ask: **a drag that starts inside a block moves the block.**
Dragging a line of text in the cover block used to do *nothing at all* — `LOCK_PROPS` sets
`draggable: false` and `tlb-move` refuses outright — which reads as broken rather than as protective.
Promoting the target to the nearest group boundary turns that silent refusal into the move the
gesture obviously meant. `delegate.move` would have said the same thing natively and was rejected
for needing a per-component model write where one option rewrite does.

**The handle came back as an affordance, not an action bar.** Duplicate, Delete, Wrap and the rest
stay in the indicator and the menus where 0028 put them; what came back is a grip you drag. It rides
in `Canvas.getToolsEl()`, which `updateToolsGlobal` already keeps glued to the selection through
scroll, zoom and resize — the resizer lives there for the same reason — so a child at
`left: 50%; top: 100%` is centred under the selection by construction, with no coordinate maths and
no reposition listeners at all. `plugins/CanvasMenu` has to compute a position because a right-click
has no tracked box. This does not.

**One compromise, and it was forced.** In flow mode the move grip is a *badge* rather than a handle.
A drag begun outside the iframe reaches `tlb-move`'s non-absolute branch, which arms
`initSorterFromModels` — a sorter that takes no start point and simply follows the pointer once it
enters the canvas. That is click-to-pick-up / click-to-place, a different interaction wearing the
same control, and it is exactly what 0028 named when it refused a Move button. Designer mode's drag
is `core:component-drag`, which does work from a button. So the grip is live where the gesture is
real and passive where it is not, and its tooltip says which. Offering a handle that misbehaves in
one mode would have been worse than the problem being solved.

**Rotation could not use `transform`, and finding that out was the whole design.** Every animation
preset's keyframes end at `transform: none` and the entrance rule sets `animation-fill-mode: both`,
so an animated element holds that final frame permanently — a rotation stored in `transform` is
erased the moment any entrance finishes, on the published page, for good. A looping preset would
never let it apply at all. And `transform` is already a designer-facing field in the Extra sector, so
the two would overwrite each other in one `#id` rule. The independent **`rotate`** property has
neither problem: CSS applies `translate`/`rotate`/`scale` *before* `transform`, so it composes with
`transform: none` rather than losing to it, and nothing else in this codebase writes it. It is
registered in the General sector too — a handle that writes a property no panel can show is a trap,
and this is one most designers have never met.

**Three bugs, all caught by tests rather than by reading.** `/rad$/` also matches `"grad"`, so
gradians were being read as radians and a right angle came out as 329.58°. Normalising an angle
before rounding it turned 359.96 into `360deg` instead of `0deg`. And the textbook
`((d % 360) + 360) % 360` reintroduces float error for a value already in range, so 12.3 was written
into the stylesheet as `12.300000000000011deg`; only negatives need the shift.

Two smaller things fell out. ⌘D is the **first keymap this repo has ever registered** — everything
else is GrapesJS' defaults, including bare-letter selection navigation on `a`/`s`/`w`/`d` that
nobody had written down, which is now in `editor-user-flow.md` along with every other shortcut and
gesture. And the action menu had been advertising `Esc` for *Select parent* while GrapesJS bound
that command to the letter `a` and nothing rebound it — the label was simply false. Binding Escape
was the better half of the fix. Duplicate reads `componentActions().canDuplicate`, the same oracle
the three menus consult, so "except locked components" is one rule rather than two that can drift.

## 2026-08-21 · A field that says which breakpoint it is talking about

Since ADR 0023 the cascade is mobile-first — the phone design is the unconditional base, tablet and
laptop are `min-width` overrides — and until now the Style Manager said nothing about it. Every edit
lands in the selected viewport's media query, so you could type a value on Laptop, switch to Mobile,
and find the field empty with the value still there one viewport away. Worse, you could edit on
Mobile and watch nothing happen, because Laptop was quietly overriding that property. Each property
field now grows a small indicator when the property is set on a breakpoint you are **not** looking
at, and its popover names each one with its value, jumps to it, copies it here, or clears it.

**Amber only for the case that actually misleads.** A value on a *narrower* breakpoint is the
cascade working as designed — it is the value in the field. A value on a *wider* one is the reason
an edit appears to do nothing, so that is the only case that gets a colour, and the sentence
explaining it is spelled out on the **nearest** wider row rather than on every one of them. The
button renders nothing at all the rest of the time: it sits in the label row of forty-odd fields,
and a permanent strip of viewport dots would cost more attention than it returns.

**Two viewports, one breakpoint.** Mobile and Responsive both carry `widthMedia: ""` and resolve to
the same CssRule, so `helper/device-medias.ts` dedupes by media rather than by device id — and by
`priority`, not collection order, so the answer does not depend on how `DeviceManager` holds its
models. Without that, the fluid viewport would have had no current breakpoint at all and every
property would have reported its own base value as belonging somewhere else. The helper replaced an
inline copy of the same formula in `plugins/FreePosition`, which now has one caller's worth of
truth instead of two.

**A composite child never appears under its own name.** `padding` is a *combined* composite: the
panel writes one `padding: 4px 8px` declaration, so a `padding-top` field looking only for
`padding-top` would report "not set anywhere" while the value was plainly on screen. `background` is
the mirror image — a *detached* stack whose layers are written out individually, so the parent's own
name never appears. Matching therefore walks own name → parent shorthand → children, exact match
first, and a row matched only through a shorthand shows the shorthand and refuses to clear it: that
would drop the other three sides too, and the tooltip says to use the Padding field instead.

**The read is done once for the panel, not once per field.** `Css.getIdRule` scans the rule
collection and the panel re-renders on every keystroke that reaches GrapesJS; a hook per field would
have been roughly two hundred scans a render against three. It is a provider, and each field does
object-key lookups against the result.

The matching rules are tested against fake `Property` objects rather than real ones, because a
headless `PropertyNumber` cannot parse a value — `parseValue` reaches through `this.input`, which
only exists once a view is mounted, so styling a component with the real sectors registered throws
out of band. What the real sectors *produce* is pinned separately, against the real thing: that
`padding` expands to four sides, and that `background` is the one detached stack whose children have
to be searched.

## 2026-08-21 · The unit that would not stick, and the value that would not clear

Three asks that turned out to be one root: the Style Manager's fields were text boxes with no value
lifecycle worth the name, and nothing else in the editor knew what unit a value was in.

**The clear bug had two causes, not one, and neither was a missing guard.** `handleChange("")` called
`prop.setValue("")` — `@private` in GrapesJS, and it skips `_up` entirely. On a composite like
`margin` that leaves the four children intact, and `__getFullValue` then *derives the old shorthand
back from them* and writes it to the rule: a literal write-back. On a plain property like `font-size`
the declaration really was removed — and then `StyleManager.__upProp` refilled the property from
`parentStyles`, which under mobile-first includes the base rule, so clearing at Laptop put the
phone's value back. A `useEffect` keyed on the value *read during render* then copied it into the
input. Two mechanisms, one symptom, and the symptom is why it read as "the last saved value": on a
mobile-first sheet, that is usually exactly what it is.

The fix is not a guard but a distinction. A field's text now holds only what is set **at the
breakpoint being edited**; an inherited value is the dimmed placeholder. `hasValue({noParent:true})`
and `hasValueParent()` are the discriminator, and `StyleManager/index.tsx` had been drawing its
sector dots from that same pair all along — so the input now agrees with the dot beside it. The value
state and the sync effect are **gone**: a `Property` is a live Backbone model and the panel already
re-renders on `style:custom`, so deriving on render is both simpler and always right. The only local
state is the draft being typed, which is precisely what a sync must never overwrite.

**Then the user came back from Figma and corrected the design, for the better.** The plan had a
number input plus a unit dropdown. What Figma actually does is a dim glyph on the left that *is* the
drag handle, and the value as free text. Adopting that collapsed two components into one: with the
value as text, the `number` branch and the plain-text fallback stop differing, and the fallback was
where `z-index` and `rotate` had been living — the two properties a designer reaches for immediately
after free positioning. It also fixed the small daily weirdness of typing `20px` and watching the
`px` jump out of the box into a dropdown.

**The correction that made free text actually work is the interesting part.** "Type any unit" is not
free: `PropertyNumber.parseValue` keeps a value only if it is a number carrying a unit from that
property's `units`, or a keyword from its `fixedValues` — and turns everything else into `''`, which
*deletes the declaration*. GrapesJS' defaults are thin enough that `none` vanished on every numeric
field, `auto` vanished on `font-size`, and `unset`/`revert` were legal nowhere. So each property's
keyword list became a **product** decision, widened deliberately in the sector config, with a narrow
raw path for `calc()` and `var()` that bypasses the parser rather than feeding it something it will
eat. There is a latent library bug underneath: the check is `'^' + fixed.join('|')`, which anchors
only the first alternative, so `22inherit` reads as `inherit`.

**Two traps the gestures walked straight into, both found by tests rather than by reading.** A commit
whose value equals the last partial writes **no undo entry at all** — Backbone fires no `change`, so
nothing is written and nothing is recorded; GrapesJS' own input offsets by a step and restores to
force a diff, and every scrub here now does the same. And a gesture must read its base from the
*property*, not from its props: the panel re-renders on a debounced `style:custom`, so up-then-down
landed on 9px instead of 10px because both presses measured from the same stale snapshot. The
relative `+8` case had the same shape from the other end — it was using the draft `"+8"` as its own
base and doing nothing at all.

**The drag now keeps the unit each axis already has**, per side, read from the specified declaration
rather than the computed one — computed resolves `%` and `px` to the same used pixels and cannot tell
them apart. Only `px` and `%` are preserved, and that limit is deliberate: `rem` and `vh` would each
need a basis the drag does not have, and converting them would quietly discard the intent. The seed
stays `%`, so ADR 0027's argument is untouched and pixels are opt-in. `parsePx` grew into
`parseLength` on the way — it had been exported, tested, and called by nothing.

**And the audit turned up four more faults in the same path**, of which one was real corruption: a
fully cleared composite joined its children to `"   "` — three spaces, which is *truthy*, so
`setStyle` kept it and whitespace was written into the stylesheet. The slider rendered an unset
`opacity` at zero rather than its default, which reads as "this element is invisible", and flooded
the undo stack with every intermediate drag position. One claim in the original audit turned out to
be overstated and is worth correcting: clearing one side of a combined `margin` does not shift the
other three — the cleared child returns its default `"0"`, which is a truthy *string*, so it holds
its position. It resurrects as `0` instead of disappearing, which is inherent to writing a shorthand.

One thing worth recording because it shaped every test: this is only testable in **jsdom**, not a
headless editor. `PropertyNumber.parseValue` reaches through `this.input`, which `initialize` only
builds `if (hasWin())` — so headless cannot parse a numeric value at all, and the clear bug is
invisible there.

## 2026-08-21 · A link you can wrap around anything, pointing wherever the customer says

The editor has shipped a Link block since the beginning: core GrapesJS `type: "link"`, an `<a>` with a
text child. Two things it could not do, and each made the other worse. **Nothing else could be a
link** — a designer wanting a tappable button, image or card had to use the link block or nothing, so
the button block was decorative. And **the `href` was a literal**: `content` and `src` were bindable
and `href` was not, so the one value on an invitation most likely to differ per customer — the venue's
Maps URL, the gift link, the RSVP form — could only be changed by opening the editor.

*Wrap in link* fixes the first by making the anchor a **wrapper**, so no other block type has to know
about links. It has two behaviours, and that is not a nicety: **an `<a>` may not contain interactive
content.** The spec forbids it, a nested control has no defined click target, takes two tab stops and
is announced wrong by a screen reader — and browsers parse `<a><button>` silently, which is exactly
why it ships. So a `button`, `input`, `label`, `details`, `video` or any other interactive element is
**converted** into an anchor; everything else gets one **around** it. The menu says which, because one
label would be wrong half the time it was shown.

The conversion is where the interesting part was, and it took two measured GrapesJS facts that both
produce components which look correct in the tree and wrong on screen.

**`Component.toJSON()` is a shallow clone.** It bottoms out in Backbone's `Model.toJSON`, which is
`_.clone(this.attributes)` — so `json.components` is the component's *live* `Components` collection,
not an array of definitions. `JSON.stringify` hides this completely, because the collection has its
own `toJSON` and inspects as a plain array. Read the JSON, `remove()` the component, append the JSON:
the remove empties the collection the definition is still pointing at. A button labelled *RSVP*
converted to `<a><div></div></a>` — label gone, stray div in its place. It read like a parser bug and
was an aliasing bug.

**And `remove()` destroys the component's `#id` CSS rules.** Preserving the id — which
`Component.createId` allows, and which is the whole trick that lets a rebuilt component keep every
`#id` rule matching — preserves the id and *not* the styling. So the conversion snapshots the rules
first and re-creates them after, across every `mediaText` **and** state. The state half is its own
trap: `selectorsToString()` renders a `:hover` rule as `#id:hover`, so a naive equality filter drops
every state a designer wrote while the base rule survives and makes it look like it worked. Both of
these were found by tests written to assert something else, and both are now in `RISKS.md`.

Binding `href` turned out to be the *simplest* of the four appliers rather than a special case.
`content` is a prop; `src` is a prop `ComponentImage` mirrors into an attribute, with a documented
trap about writing the attribute back. `href` has no prop at all, and GrapesJS resolves attribute
resolvers natively — `getValueOrResolver('attributes', …)` is what `getAttributes`, `getAttrToHTML`
and `toJSON` all read. One `addAttributes` call, and one read from the right bag. The round-trip
through save deserves a note, because it looks broken and is not: `Component.toJSON` passes the
*resolved* attributes down, and `StyleableModel.toJSON` → `getProps` is what swaps the resolver back
in. Two layers, and nothing else in the repo depended on it, so it has a test now.

The last piece is a security boundary, and it is the reason `PluginLink` declares `production` rather
than just `editor`. An `href` is the only bindable value that is also an **instruction to the
browser** — `javascript:`, `data:text/html`, a scheme split by control characters, a
protocol-relative `//` that silently leaves the site. So the allowlist runs in `getAttrToHTML`, the
last point before markup reaches a guest, and **not** at the trait input: the value can also arrive
from a bound content field a *customer* filled in, from an imported project, or from the generator.
Editor-only sanitisation would clean the canvas and publish the raw value, which is the worst
possible split. A refused value drops the attribute entirely rather than being cleaned — the anchor
renders as inert text, which is visible and fixable, where a half-cleaned `href` that still executes
is not.

## 2026-08-21 · The lag that was a getter

Typing in the Content Fields **Sample** panel made the editor stutter, and the obvious reading —
"it updates on every change, so debounce it harder" — was wrong twice over. It was *already*
debounced, at 400 ms. And a longer debounce only makes the freezes rarer, longer, and worse timed,
because a slower debounce lands the write closer to whatever the designer clicks next.

So the first thing was to measure rather than tune. On a synthetic template of **1,288 components and
1,718 style rules**, one committed keystroke cost **259 ms** of model-layer work — and almost none of
it was the canvas.

**It was `editor.getProjectData()`, in a listener, three to seven times per write.**
`readContentFields(projectData)` reads exactly one thing: `dataSources[i].schema`. Getting that
projectData serialises **every component and every style rule in the document**: 63 ms a call, ~100%
of it in the serialisation. Three live listeners were doing it — the Content Fields provider, and
`use-content-binding`, which is mounted **once per rendered trait field**, so a selection with three
traits paid for it three times. The schema those calls were after is sitting on the data source as a
plain attribute, because that is where `commit()` writes it: **0.004 ms.** Four orders of magnitude,
for the same object.

That is a nasty shape of bug, and worth naming: `getProjectData()` is spelled like a property access
and used like one. Nothing about the call site suggests it is O(document). It is a `RISKS.md` entry
now, and two callers in the Data Sources panel still take the slow path — recorded rather than
changed, because they are only mounted while that panel is open.

**The second half is what the ask was actually about**, and it turned out the right answer is not
"update on blur" but "update on blur *the half that nobody is looking at*". A bound field's write was
one thing doing two jobs with wildly different costs. `record.set` is what paints the canvas — and
that is *all* it needs, because GrapesJS' `DataResolverListener` subscribes to the record's own
`change` event. The other two — `collection.trigger("data")`, which exists purely to wake the React
panels, and the schema `default`, which is what makes a customer's invitation start out complete —
are expensive and change nothing on screen. So they wait for blur, Enter, or a long idle; the cheap
one keeps up with your typing, which is Sample mode's entire reason to exist. 259 ms became 0.01 ms
per keystroke, and 0.03 ms on blur.

The worst offender turned out to be the one place with **no** debounce at all: a repeater cell wrote
the whole row array *and* the schema, synchronously, on every character. It has a draft now, like the
style fields got last week.

**And the split immediately produced a bug worth keeping a test for**, because it is invisible from
the outside. After a live write, the record holds the typed value *and the commit has not happened*.
So a "has this changed?" check measured against the record concludes **no**, cancels, and the durable
half never runs: the canvas is right, the designer sees their value, and nothing persists. The first
version of the refactor did exactly that. Dirtiness has to be measured against the last *committed*
value — which is the same trap the style scrub hit from the other direction a day earlier, where it
read its base from a stale render-time snapshot. Twice in two days, from opposite ends. The shared
timer hook now owns no dedupe at all and says why, so the next caller has to decide consciously.

## 2026-08-21 · The date nobody had formatted

A bound `date` content field stored `"2026-11-14T09:00"` and published `2026-11-14T09:00`. Not a
hypothetical: the Agenda block's time column shipped it as the time of the akad, and the seeded hero
fragment — the first block a new template gets — shipped it under the couple's names. There was no
date formatter anywhere on the render path, in a product whose entire subject is one date.

**The interesting decision was where the format lives, and the answer is the binding.** Per *field*
was the tempting shape, because that is where every other option lives, and it cannot express the
thing anyone actually wants: a cover with a huge `17`, a details line reading
`Sabtu, 17 Januari 2027`, and a footer with `17.01.2027` — all from one question the customer answers
once. Per field, that is three duplicate fields and a customer typing their wedding date three times.

So the format rides on the resolver, next to `path` and `defaultValue`. That works because of two
GrapesJS details that had to be read rather than assumed: `isDataResolverProps` checks `type` alone,
so an unknown key never stops a resolver resolving, and `DataVariable.toJSON` strips only keys equal
to its `defaults()` — so ours survives a save. The flip side is worth writing down: **GrapesJS stores
the key and never acts on it.** `getDataValue` rebuilds a four-key literal from its own attributes,
so nothing in the library will ever complain if the key is misspelled. A new resolver *type* was not
available either — `getDataResolverInstance` is a hardcoded switch that warns and gives up.

**Then the obvious mechanism turned out to be a correctness bug**, which is the part worth
remembering. `DataVariable.prototype.getDataValue` is the one funnel every resolved value passes
through — props, attributes, styles, canvas and publish alike — so patching it is the whole feature
in three lines. It also breaks the countdown. The countdown binds the *same* `eventDate` into a
`data-target-at` attribute and parses it with `naiveToEpoch`; the agenda does the same for its
calendar links. Hand either one `Sabtu, 17 Januari 2027` and it returns `NaN`, so both fall into
their "unset" state on every published invitation **while the visible date looks perfect**. Silent,
total, and invisible in review.

The distinction that matters — *is this value read by a person or parsed by a script?* — does not
exist at the resolver. It does exist at the component type. So the format is applied on `text`, the
seam this repo already uses for image `src` and for `href`, and it is structurally unable to reach an
attribute. `src`, `href` and style bindings get no formatting, which reads like a limitation and is
the actual feature.

**Two smaller traps.** Formatting a wall-clock string needs no timezone, and threading [ADR 0013]'s
`utcOffset` into it — the natural-looking move, since that ADR put the offset on every date-consuming
block — prints the wrong *day* whenever the conversion lands on the far side of midnight. The
formatter parses digits and prints digits; `Intl` is used for month and weekday names only, through a
UTC round trip that cancels itself. And "follow the guest's browser locale" was asked for and is not
reachable: published pages are static HTML with `revalidate = 120`, so one render is cached and
served to many guests, and reading `Accept-Language` would hand one guest another's locale out of the
cache. The designer picks instead, which has the side benefit of being the only option where the
canvas shows what actually ships.

**And the picker had a bug that only a test could have found.** Clicking *Custom…* opens a pattern
box; Radix restores focus to the trigger when the menu closes, on the same tick the box mounts and
autofocuses, so the box blurred instantly — and blur commits, so an empty value cleared the format.
It appeared and vanished faster than a person would trust their own eyes about. The component test
caught it as a state trace: `null → "" → null`. Focus is deferred a tick now, and an untouched blur
writes nothing at all, because blur is not always the designer's doing.

## 2026-08-21 · The same trap, a third time

Picking a date format did nothing on the canvas. The model was right, the published page was right,
and the editor showed the old text — which is the most misleading combination available, because
every test passed.

The cause is one I had already written two ADRs about. `ComponentView` repaints text on exactly two
signals: the initial render, and `change:content`. A format change writes a **new resolver** whose
*resolved* value is byte-identical to the one already there — same date, different rendering — and
Backbone fires nothing when a `set` does not change the value. Measured: `change:content` fired
**zero** times.

That is the third appearance of one shape, and it is worth naming because a fourth is likely:

- the style scrub whose commit equalled its last partial, so the gesture left **no undo entry**;
- the bound field whose live write had already put the value in the store, so the dirtiness check
  concluded nothing was owed and **nothing persisted**;
- and now a format change where the value is identical by construction, so **nothing repainted**.

Every time, *the interesting state sits beside the value rather than in it* — the undo entry, the
durability, the rendering. And every time it failed silently, with a plausible-looking screen. The
fixes do not generalise into one mechanism, but the question does: **when this state changes and the
value does not, what fires?**

Here the answer was `__data_values`, where the watchers keep their resolvers. Two details of the fix
were worth more thought than the diagnosis. It calls the view's own `updateContent` rather than a
private helper, because that method already decides format-versus-raw — so *clearing* a format
repaints back through the same path that applied it, and the two directions cannot drift. And it is
gated on the component **having a binding**, not on having a *format*: the obvious guard repaints
when a format is applied and stays silent when one is removed, which would have made *Show the
stored value* inert in exactly the way the listener exists to fix. I wrote it the obvious way first
and the test for the second direction caught it.

Also worth recording: the four canvas tests written a few hours earlier all called `updateContent`
by hand. Every one of them proved the *painting* and not one of them proved the canvas was ever
**told** to paint. A test that invokes the thing it is testing cannot discover that nobody invokes
it.

## 2026-08-21 · An audit, and the bug I had shipped that morning

A cleanup pass before starting anything new. The most useful thing it produced was not the list of
bugs — it was the reason bugs survive here: **nothing runs the tests.** No CI, no root `test` script,
and no `test` task in `turbo.json`. So `@repo/font-preview-gen` had been shipping two failing tests,
and the only way to have known was to type a filter nobody had reason to type.

Those two failures were a real regression, not a stale expectation: `generate()` had lost its
argument validation, so a missing `input` died as
`Cannot read properties of undefined (reading 'ok')` deep inside a `fetch`. An argument mistake
wearing a network error's clothes, debugged in entirely the wrong place.

**Verifying before fixing turned out to be the highest-value part of the pass.** Three entries in
`RISKS.md` would have sent me to fix code that was already fixed — the orphan-`#id`-rule sweep *is*
`withoutCollectionArtifacts`, on the save path, tested; both O(document) listeners had already been
converted; and `@repo/ui`'s type error had been fixed by me, days earlier, and forgotten. One entry
was worse than stale: a file filed under *dead scaffolding* was live code with a production bug in
it. `font-picker/item.tsx` built every preview URL from `http://localhost:3003`, so **every font
thumbnail in the picker 404'd on any deploy**, or was blocked as mixed content over HTTPS. The
variable that should have been there had existed all along and was imported by nothing. A file that
looks like a leftover is worth a grep before it is worth a verdict.

**And the adversarial review of my own week found seven defects, one of which was serious.** Adding
`contentFields`/`repeats` to `readBound`'s dependencies — for the date-format picker, the day before
— made `use-content-binding` an **unbounded render loop**: the subscribing effect depends on that
callback, and its own `sync()` sets both states to a *fresh array* every call. `TraitPropertyField`
calls the hook once per trait row, so selecting anything started three to seven copies. I verified it
rather than reasoning about it: the test hung at 90 seconds and again at 120, against an identical
harness without the hook that passes in one. The fix — pass the values in rather than close over them
— also cured a quieter fault it had been masking, where the picker read the *previous* pass's fields
and so had no `control` at all on the first sync.

Two more were silent data loss, and both came from giving a repeater cell the debounced write a
scalar field uses. A cell is identified by *(row index, column)* — rows have no stable id — so a
queued write and a structural change to the array are conflicting edits with **no correct
resolution**: reorder a row mid-drag on a colour slider (a picker never blurs, so nothing flushed)
and the queued value landed on whatever row had moved into that index. Removing the row instead lost
the edit outright, because the cadence hook cancelled on unmount — the one case its own docblock
named as the reason the idle timer exists.

The fix was to delete the mechanism rather than race it, and the justification was a measurement: the
draft had been added when a keystroke cost 259 ms, and [ADR 0033] found *all* of that in
`getProjectData()`. A cell's durable write now measures ~0.03 ms and costs **nothing** in undo —
data-source writes are not on the undo stack at all, which I checked rather than assumed. So the
debounce was buying a saving already made elsewhere, and paying for it with two bugs.

Also fixed: dirtiness in `useRecordField` was measured against the last *committed* value alone, so
typing a character and deleting it left the input, the record and the stored default all disagreeing
with nothing committing on blur — it needs both refs, because the two failures are mirror images.
`safeHref` let `/\evil.example` through, which browsers resolve off-site, and refused
`rsvp?time=10:00`, which they do not. And *Turn into link* reused "may not nest inside an `<a>`" to
decide "should **become** an `<a>`", so it rebuilt a `video` as an anchor and threw the video away,
under a menu label saying it had turned it into a link.

Ten of my own ⚠️ comments claimed guarantees the code did not provide, and I treated those as
defects rather than tidying. One contradicted itself two sentences later: *"Indonesian connecting
words need no escaping — only the letters that happen to be tokens do."* `a` is a token, so `pada`
renders `pamdam`.

The gate is the durable part of all this. `pnpm test` now runs both unit suites — 1,230 tests, no
infrastructure — with the integration suite kept behind `pnpm test:int`, because a `test` that needs
Postgres running is a `test` nobody types. Excluding two vendored minified bundles and Payload's
generated files from lint took the repo from 1,334 warnings to 273 without touching a line of
first-party code; a count that is 90% noise is a count nobody reads.

## 2026-08-22 · The font you already used, one click away

The complaint was concrete: to reuse a font that is already on the template you scrolled 2,000
rows or retyped its name. Two docs had asked for the same thing and had already named the
taxonomy — `editor-specification.md` wants families "grouped by mood", and `editor-spec.md` filed
the flat list under *Not built yet*.

The data turned out to be sitting there. Fontsource's `category` was already in the fetched payload
and already interpolated into every option's value, because it doubles as the CSS fallback in the
stack. "Used in this template" was already `projectData.fontFamilies`, which the picker itself
populates. So no service change and no schema change: order the array, insert headers, pin the
registry.

The one structural constraint was Base UI's. Its `items` array **is** the keyboard index space —
arrow keys walk it in order and `aria-activedescendant` is `${rootId}-${index}` — so grouping
cannot be a render-time concern without making the highlight jump around the screen. Display order
had to be the array's order, which put the whole of it (`orderFontOptions`, `buildFontRows`,
`fontCategoryOf`) in `@repo/editor/fonts` as pure functions with nineteen tests, and left the
headers as rows that are deliberately **not** items: no index, no id, `role="presentation"`. What a
header would have said lives in each option's accessible name instead — *"Poppins, Sans serif"* —
which is also what makes the pinned section legible without sight.

Three live faults came out on the way. `staleTime: 60 * 60` is 3.6 seconds, so the browser was
refetching all 2,083 families every few seconds. `getItemKey` indexed the unfiltered array while the
virtualizer counted the filtered one. And the registry of selected fonts was a module-level `Map`,
which two editors on one page would have shared — now a `WeakMap` keyed by the editor, with
`usedFonts(editor)` as the read, because the persisted copy is only reachable through
`getProjectData()` and [ADR 0033] banned that from anything interactive.

The accessibility claim is the part I had to correct. The plan asserted that arrow-key navigation
past the rendered window was broken; it was not. Base UI scrolls the highlighted option into view
itself, and stepping one row at a time never leaves the overscan window, so it always worked — I
measured it by unwiring `onItemHighlighted` and watching the test still pass. What *was* broken is
the wrap: `ArrowUp` from the first option jumps to the last, 2,000 rows away, where nothing was
mounted and nothing rendered — so a keyboard user asking for the end of the list saw no highlight at
all. That is the fix, and the spec now says so in those words rather than the ones I had guessed.
`End` moves nothing either way; in a combobox the caret owns that key.

Left alone deliberately: category filter chips, and sticky headers — the scroll container is
`contain: strict` with absolutely-positioned rows, so `sticky` cannot work without the pinned-header
dance, and the pinned section already answers "where am I". Also recorded rather than fixed: one
click still emits an `@font-face` for every weight × style × subset the family declares, whether the
document uses it or not.

## 2026-08-22 · The row that swallowed the keyboard

"Delete and Duplicate don't work when I click on the layer *label* — they work when I click beside
the icon." Both halves of that are true, and the reason is one line of GrapesJS.

Every editor shortcut is gated on `Canvas.isInputFocused()`, which exempts
`['body', ...notTextable]` — and `notTextable` defaults to buttons, links, checkboxes and radios. A
focusable `<div>` is not on that list. The Layers row is a `<div tabIndex={0}>` because `F2`/`Enter`
need somewhere to land, so **the change that made the tree keyboard-navigable is the change that
silenced the keyboard**: clicking the label put focus on that div and undo, redo, copy, paste, delete
and ⌘D all went quiet until focus moved. Clicking the gutter left focus on `<body>`, which is why the
left edge of every row kept working — by accident, not by design.

⌘D was the misleading one. The capture-phase claim added last week means Chrome never bookmarks, so
the only symptom of the gate refusing it was *nothing happening at all*.

None of this was a discovery. `general.test.ts` had already written down "a `<div tabindex>`, a
`[role=menuitem]`, a Layers row are all outside `notTextable`" and then fixed only ⌘D's
`preventDefault`. This is the rest of it.

The decision worth recording is the one I did **not** take. `hotkeys.ts` still advertised an
override of `Canvas.isInputFocused` — with a dead helper and its own tests sitting there unused —
and it is the wrong default rather than merely abandoned: it turns *deny unless known safe* into
*allow unless known text entry*, which makes Backspace delete the selection whenever a Radix menu
item, a focusable card or a slider has focus. So the gate stays GrapesJS' and elements opt **in**,
through one attribute in `notTextable`. ⚠️ Supplying that option *replaces* GrapesJS' list instead of
extending it, so ours re-lists the four defaults — omitting `button` would have silenced every
shortcut after a click on any button in the editor, silently. Two tests now say so from both sides.

The marker is conditional, which is the other half of the design: a row is transparent **only while
it is the selection**. Shortcuts act on the selection, not on the focused row, and the row is
tabbable — so an unconditional marker would let `Tab` leave Backspace deleting something highlighted
elsewhere on screen.

The eye, pencil and padlock became real `<button>`s in the same pass, and that fixed a live fault
rather than only an accessibility one: a click on a non-focusable child delegates focus to its
focusable ancestor, so clicking the eye broke the shortcuts exactly like clicking the label.
Measured, both before and after — and each claim in the new e2e was checked by disabling the fix and
watching it fail: the two label tests fail without the marker, the eye test fails with the eye back
as a `<div>`. The one place shortcuts must stay dead — typing a layer's name — needs no special case,
because the gate tests the focused element with `matches` and the rename box is a different element.

Two findings recorded rather than fixed: the expand caret is the one tree control with no keyboard
path at all, and it sits outside `[data-layer-item]`, so the left ~10% of every row also silently
refuses to drag-reorder. And hiding a layer still selects it, because the eye is the one control
without `stopPropagation`.

## 2026-08-22 · The colour that could not be a style

Two asks in one message: *binding a variable on a style property does not offer content fields*, and
*I want a dresscode block showing several colours from a repeatable content field*. They read as one
feature. They are not, and the reason is the interesting part.

**A style binding cannot be per-row, and it fails plausibly rather than visibly.** A style write
lands in a CSS rule — `avoidInlineStyle` is on, so `setStyle` delegates to `cc.setIdRule` — and a
`CssRule` has no `collectionsStateMap`. The rows of a repeat share the template item's id, so there
is exactly one rule, and it holds whichever row resolved last. Measured over three rows: one
declaration, `#00ff00`, on all three swatches. Not "all identical by accident" — all painted a colour
that *is* in the data, which is what makes it look like a rendering bug rather than a category error.

So the swatch went looking for another channel, and three of the four candidates fail silently. A
literal `style` attribute is lifted into an `#id` rule exactly as `class` is lifted by `initClasses`.
A resolver in `attributes.style` vanishes — no attribute, no rule, no error. A `data-*` attribute plus
a script is defeated three separate ways: the repeat has no root to hang a script on,
`PluginContentFields` has no `plugin` function so nothing would ship, and
`ComponentView.updateAttributes` begins with `__clearAttributes()` while `renderAttributes` never
re-runs the script, so the canvas would go stale on every keystroke.

What works is an **SVG presentation attribute**: `svg > rect` with the row's colour in the rect's
`fill`. Not CSS, not `style`, so it rides the ordinary attribute-resolver channel — and `svg`/`svg-in`
are GrapesJS core, which means a published dresscode needs **no plugin and no JavaScript at all**. It
is now the one section block on the platform declaring `environments: ["editor"]`, asserted headlessly
with `plugins: []` and again in a browser with scripting switched off. Core also marks `svg-in`
unselectable, so the designer cannot reach the `<rect>` and cannot unbind it — the protection
`editable: false` gives a bound text node, for free.

Getting there corrected something the repo had written down twice. Both `plugins/DataSources` and
ADR 0015 say a repeat's rows *share* their `attributes`. They share **literal** attributes:
`updateSymbolOverride` pushes `'attributes'` onto the per-instance list as soon as one key inside it
holds a collection resolver. Which reframes the old bound-image bug — the resolver was in the `src`
*prop*, so `attributes` was never marked per-instance, and the view's write hit a genuinely shared
object. It was never "views must not write attributes"; it was "do not write into a key this component
has not marked per-instance".

The reported bug turned out to be a two-line cause with a four-fault tail. The style picker enumerated
each record's own `attributes` keys, and content fields live in the reserved source's **`schema`** — a
record created empty that only gains keys for fields with a `default` or a typed sample value. So a
field declared a second ago showed as `content → values → ∅` while the trait picker listed it
immediately. The fix was to delete the bespoke menu and render the trait picker, which already had
labels, the current binding highlighted and a *Remove binding* item — minus the repeat tier, whose
absence is now the guard that makes a per-row style binding unreachable. Alongside it: a bound style
property was rendering the **ordinary colour input**, whose next click wrote a plain hex over the
resolver and destroyed the binding with the canvas looking perfectly correct; the bound check read the
base breakpoint, so a binding made on Mobile never lit the button; and `clearBinding` deleted from
`__data_values` behind Backbone's back, leaving the resolver subscribed to re-apply on the next record
change. The whole path had no tests. It has eleven now.

One thing cost nothing: `control: "color"` already existed at every layer — the designer's dialog, the
Sample form, the record editor, and the customer's repeater row. The gap was only that a colour column
rendered as *bound text*, printing `#8a9a5b` where a swatch belonged.

And one bug this would have shipped. `defaultValue` fires only for a **missing** key, but
`repeaterRowDefaults` seeds a blank row's column as `""` — so an empty colour is the *normal* state of
a new row. An empty presentation attribute is invalid, gets dropped, and then inherits, which without
a guard means **black**: a colour nobody chose, reading as one they did. Closed twice over, from the
markup (`fill="none"` on the parent) and from the data (`DEFAULT_COLOR_VALUE`).

## 2026-08-22 · The swatch that should have been a background all along

Follow-up in one sentence: *"i mean it is just background color that will be bind from content
[field], so user can freely add or remove the color and manipulate it."*

Fair, and the previous answer had optimised for the wrong thing. The SVG `fill` was correct about
every measurement — a literal `style` attribute is lifted into an `#id` rule, a resolver in
`attributes.style` vanishes, the Style Manager's own binding paints the last row's colour on every
row, and an attribute-plus-script goes stale on the canvas — and then drew the wrong conclusion from
them: that a real `background-color` was unreachable. It was reachable the whole time, just not
through the stylesheet.

A resolver in a **prop** is per-row on its own. That is the same fact the earlier work had already
dug up and written into an ADR — `updateSymbolOverride` marks a prop holding a collection resolver as
a per-instance override — and it is exactly how a bound image's `src` works. So the colour goes in a
`color` prop and a registered type turns it into an inline declaration: `getAttrToHTML` for the page,
which is what `getHtml()` calls, and the view for the canvas. A swatch is now a plain `<div>` with a
plain `background-color`, which is what was asked for and what a designer can style without thinking
about it.

The honest cost is stated rather than traded away quietly: the render path now depends on the plugin.
An unregistered type does not error, it degrades to a bare div — and for a swatch that means an
*invisible* one, with the names still reading correctly and the layout intact. So the plugin declares
all three environments, the type is in the generator allowlist, and a test renders with `plugins: []`
to reproduce the failure deliberately. The property the SVG had and this does not, on the record.

Two things I got wrong on the way and had to measure rather than argue. Passing the plugin's raw init
function where `renderProjectData` wanted a plugin *descriptor* registered nothing — and the symptom
was the markup rendering perfectly with no colour, which is precisely the failure mode above wearing a
different hat. And the docblock I wrote for `extendFnView: ["updateAttributes"]` claimed it protected
the element's classes and id. Removing the flag proved that wrong: the colour and the classes both
survive (classes come from `updateClasses`, a different method). What is lost is `id`,
`data-gjs-type`, `data-gjs-highlightable` and `draggable` — and the `id` is the one that bites, because
`avoidInlineStyle` puts every Style Manager edit in an `#id` rule, so a designer's styling would have
stopped applying **on the canvas only** while publishing correctly. The e2e now asserts the id for
that reason rather than asserting the colour twice.

One thing got simpler. The SVG needed a literal `fill="none"` on the parent because an empty
presentation attribute inherits, and an unset colour would otherwise have published black. A
background has no such trap: no colour means no declaration, so an empty swatch is transparent and its
border is what reads as "not chosen yet".


## 2026-08-22 · Asked three times, answered on the third

*"I mean I can select the color from background-color on style-field just like in trait field, user
can select the field inside the repeat item."*

Two previous attempts had shipped a working per-row colour and neither was reachable from the Style
panel, which was the entire request. Both rested on a true measurement — a `CssRule` has no
`collectionsStateMap`, so a rule cannot be per row — and one false inference drawn from it: that a
per-row *style* was therefore impossible. Only a per-row *rule* is.

Two findings turned that around. GrapesJS has a seam for exactly this and nothing here used it:
`getHtml({ attributes })` runs a callback for **every** component of **every** type, after
`getAttrToHTML`, and the product has exactly one `getHtml` call. So the published-page half is one
argument — no prototype patch, no per-type registration, no string transform. And the value has to
live in `attributes` rather than a prop: both are per-row, but only an attribute re-renders the DOM
when the resolver re-resolves. Measured on the swatch type I had shipped an hour earlier — a record
change fired `component:update:color` and **zero** `change:attributes`, so a customer editing a colour
left the canvas showing the old one. The thing I was about to build on was already quietly broken.

So a bound style is a `data-srg-style-<property>` attribute holding the resolver, hoisted into a real
declaration by the render path and by a small canvas plugin; the Style panel offers the repeat's
columns; and `canRef` comes from the property's *type* rather than a flag, which lights up every
colour input including the ones inside `border`, `box-shadow` and `background` — those recurse
through the same component, so they came free.

Two measurements changed the implementation rather than confirming it. **A synchronous canvas write
is erased**: one re-resolve fires six `change:attributes`, two of them *after* the event you would
naturally listen to, each running `__clearAttributes()`. Deferring one microtask survives the whole
cascade. And **a write on a rendered row does not reach its siblings** — the flip side of the whole
mechanism, since `attributes` is per-instance precisely *because* it holds a resolver. Clearing a
binding from the first swatch left rows two and three still painted; the fix fans every write out to
the symbol main and every instance. Neither was in the plan I wrote; both came out of driving the
real editor and watching it fail.

Three smaller ones worth keeping. The callback fires for the page wrapper and the collection node too,
with an empty attribute bag — the first version painted the whole page. A test I wrote failed because
Radix keeps dismissing a menu for a beat after a choice, so the next click opens nothing at all, with
no error; waiting for the menu to be *gone* is deterministic where a sleep is not. And two bugs that
were already there: `ComponentImage`/`ComponentVideo` drop their options in `getAttrToHTML`, so an
image's inline style is silently deleted on the published page, and the trait picker offers repeat
columns for a `collection` trait where a bare column name cannot resolve.

`srg-swatch-1` is gone. A colour column is now a plain `<div>` with a bound `background-color` — the
same thing a designer gets by hand, which was the point all along.

## 2026-08-22 · The row that folded under itself

A screenshot: a Layers row seven levels deep with its label sitting *below* its own gutter. Three
faults behind one symptom, and only the first is visible.

**The row wrapped.** `Item`'s shared base variant carries `flex-wrap`, and the label could not
shrink. That last part is the interesting half: `truncate` is `white-space: nowrap`, so the label's
*min-content* width is the entire string, and a flex child's `min-width: auto` resolves to exactly
that — so with no `min-w-0` anywhere between the row and the label, nothing in the chain was allowed
to give and the line broke instead. `maxWidth: 100%` was already there and had never helped, because
it caps the used width and says nothing about the min-content contribution. The override is local:
`asset-grid.tsx` *depends* on the base wrapping to stack a header over a footer inside one row.

**Nothing could scroll sideways.** `ScrollArea` hardcoded a single vertical `ScrollBar` with no props,
and Radix only sets the viewport's `overflow-x` to `scroll` when a horizontal bar is actually mounted
— so the panel physically could not scroll to a deep row, at either of its two nested scrollers. The
mechanism was already written down here: `block-details.tsx` documents that Radix's viewport wrapper
is `display: table` and therefore sizes to max-content, "so one child that will not shrink makes the
whole panel wider than its viewport, and the viewport's `overflow-x: hidden` then clips it instead of
scrolling to it". The right panel suppresses that. The Layers panel now wants it, and mounting the
horizontal bar turns "clips it" into "scrolls to it". That docblock also claimed a deliberately
horizontal ScrollArea existed elsewhere; it did not, and now it does.

**The width was 300px, fixed.** It drags now, 240–560, persisted, with arrow keys and `Home`/`End` on
the edge — a keyboard path the canvas resizer it is modelled on does not have. The trap worth naming:
an inline `style={{ width }}` beats `data-[selected=false]:w-0`, so a resized panel would have refused
to collapse. The width applies only while a panel is open.

Two things the tests caught that reasoning had not. The clamp's first version used `Number(value)`,
and `null`, `""` and `[]` all coerce to **0** — finite, so they clamped to the *minimum* rather than
falling back to the default: a cleared storage key would have reopened the panel at its narrowest.
And my first "it did not wrap" e2e **passed without the fix**, because this fixture's tree is only
five levels deep with short names and fits 300px comfortably; it needed the long name to become a
real test, which I verified by reverting the fix and watching it fail.

Three drafts of that spec also failed on the same mistake in three disguises — measuring the panel
mid-animation as it expands from `w-0`, once at 52px, once at 251px, and once reporting a correct
`-16` result as a mismatch because the *baseline* was the intermediate. Waiting for a named width
rather than a plausible one is what made it deterministic.

## 2026-08-23 · A deployment, and backups that have been restored

The repo had no way to reach a server: `start.sh` was three lines, and nothing was backed up. Now
`ops/deploy.sh` runs preflight → pull → **backup** → migrate → release → verify against images CI
built and pushed to ghcr.io, behind a Cloudflare Tunnel that publishes no port at all.
→ [ADR 0039](./decisions/0039-deploy-prebuilt-images-behind-a-tunnel-with-one-env-manifest.md)

*Worth remembering:* three things that only look like details.

**The web image is environment-specific and there is no way around it.** Next inlines every
`NEXT_PUBLIC_*` into the bundle at `next build`, so they belong to the image, not the container.
The build was reading them from `apps/web/.env` — which `COPY . .` swept into the build context —
so the image baked `http://localhost:3000/api` and carried a live `SERVER_API_KEY` in a layer. They
are build args now, `.dockerignore` excludes every `.env`, and `turbo.json` lists them under
`build.env`: without that last part Turbo replays a cached build with the *old* value inlined, and
the new env check passes against an artifact that is still wrong.

**A streamed `pg_dump` stores a snapshot of its own failure.** `pg_dump | restic backup --stdin`
is the obvious way to write this. restic commits the snapshot when the stream ends, so a dump that
dies partway still lands — and then counts towards `--keep-daily`, able to push a real backup out
of the retention window. This was measured, not reasoned about: the streaming form left a **0-byte
snapshot tagged `db`** behind when `pg_dump` failed on a bad password. Dumping to a file and
checking its size makes the whole class impossible. The ordering matters for the same reason —
database first, media second, so the race leaves a harmless orphan rather than a `media` row with
no file.

**Retention was a compliance question wearing an ops costume.** The first draft kept six monthly
snapshots, a perfectly ordinary default. The privacy policy and the security page both promise a
**35-day** rolling window and tell users a deletion reaches backups as they age out — so those
monthlies would have held deleted personal data for six months while a public page said otherwise.
7 daily + 5 weekly + zero monthly.

The restore drill is the part that makes any of this a control rather than a hope: it restores into
a throwaway Postgres, asserts the core tables are non-empty, and was verified failing on an empty
restore before being trusted on a passing one. Its measured RTO against production is still to be
recorded.

## 2026-08-24 · The sector a designer needed most, and never saw

Phase 0 of the editor layout model — the measurement pass before any of it gets built — was meant to
answer three research questions. It answered them, and then found something nobody had asked about.

**The Flex sector never rendered.** Ten declared properties — direction, wrap, justify, align, basis,
grow, shrink, self — and a designer had never been able to reach one of them. `PropertyFactory` gives
its flex properties `requires: { display: ['flex'] }`, and `Property.isVisible` resolves that against
the `display` *Property's* stored value: the element's own `#id` rule, never computed style. Layout in
this codebase comes from Tailwind utility classes, so `display` holds `''` on a container that is
laying out as flex perfectly well, and the condition could essentially never pass. Five sector headers
where there should have been six. `requires: undefined` on the five gated properties is the supported
fix, because `Sector` merges an `extend` object over the built-in definition. `gap` was declared in
the same pass — in full, because the factory has no definition for it at all.

**The guard for it had to be thrown away.** A vitest test asserting the sector is visible passed
against the *unfixed* config, because `isVisible` skips the `requires` branch when called without a
`sectors` argument — which is exactly what happens with no panel view. A headless editor reports every
sector visible whatever the configuration. The test proved nothing and was deleted; what the panel
*shows* is an e2e claim. `RISKS.md {#visibility-needs-e2e}` records the trap.

**The measurements themselves paid for the pass.** Snapping already works, edges *and* centres, with
no flag — and `dmode:move` / `dmode:active` carry the full guide geometry unconditionally, so drawing
real guide lines is an overlay over an existing event rather than the patching job the roadmap
assumed. All five per-axis constraint states round-trip out of their own declarations, `margin-inline`
survives into published CSS, and the five are mutually distinguishable — so constraints need **no
stored vocabulary at all**. And two upstream resizer faults were pinned with numbers: `vh` divides by
the editor window instead of the frame, and `rem` silently becomes `px`
(`RISKS.md {#resizer-units}`).

## 2026-08-24 · Two arrangements over one set of properties

The Style panel now opens in **Design** mode: nine groups named the way a design tool names them —
Position, Size, Auto layout, In its parent, Text, Fill, Stroke, Effects, More — with a one-click
switch to **CSS**, which is the old sector list unchanged. The modes are called Design and CSS
because "Designer mode" was already taken by free positioning, and two things under one name is how
a bug report becomes unanswerable.

**Almost nothing new was authored.** `arrangements.ts` declares group membership by CSS property
*name* and nothing else — no types, no widgets, no writers. The panel resolves those names against
the `Property` objects `@grapesjs/react` already hands it and renders them through the same
`StylePropertyField`, so both modes inherit the bind button and its two channels, `FieldDataBound`,
the breakpoint indicator and the own-vs-inherited clear for free, and a property added once appears
in both. A name that resolves to nothing is skipped and a group left empty is dropped, so a config
edit can only make the panel smaller — never crash the inspector. The one code change to the field
was a single line: `className` had been arriving inside `{...rest}` where the attribute declared
after it silently overwrote it, locking every field to whatever `isFull()` picked.

**A persisted width had never actually worked.** The inspector is drag-resizable now, reusing the
left panel's `role="separator"` machinery with a per-side spec — and building it exposed a hydration
hole in `useLocalStorage`. Its `useState` initializer reads storage, which the *server* cannot, so
the HTML ships the default; then the client initializer reads the real value, and the hook's mount
effect sets state to something it already equals. React bails out of the re-render and the DOM keeps
the server's number forever. Storage said 420 while the panel sat at 280.
`{ initializeWithValue: false }` is the fix. The left panel escapes it only by accident, because it
applies width solely while a plugin is selected — `RISKS.md {#persisted-geometry-hydration}`.

**And a lesson about measuring.** A dozen manual width readings pointed at a constrained element and
an `!important` rule that did not exist. The browser pane was not compositing, which freezes CSS
transitions mid-flight, so every `getComputedStyle` returned a paused animation frame. Playwright
waits for stability; both width tests were then confirmed to fail with their fix reverted, which is
the only reason to trust them.

## 2026-08-24 · Resize handles, and a prop that could not have varied

Designer mode gained resize handles. GrapesJS already had the resizer — it writes `width`/`height`
through the Style Manager's own path, into the `#id` rule for the selected breakpoint, preserving the
authored unit per axis — so the only question was which things get handles and how that answer is
applied.

**The planned mechanism was impossible, and measuring it is the only reason that is known.** The
build plan said "derive `resizable` at runtime via a `component:create` listener, never write it to
the model", which is self-contradicting: that listener *is* a model write. `resizable` is absent from
`Component.toJSON`'s delete list and `getChangedProps` drops a prop only when it `===` the type's
default — so a per-instance `set()` serialises straight into `projectData`, gets copied into every
invitation started from the template, and rides into the marketplace through `serializeBlock`. And
the one value that *is* dropped is the one equal to the type default, which is precisely the case
that cannot express "this instance differs". So the prop could not have carried a conditional answer
at all. Same failure ADR 0027 rejected `setDragMode` over, reached a second time from a different
direction.

**The real seam is an event.** `CommandSelectComponent.initResize` triggers `component:resize:init`
with a *mutable* options object and reads `opts.resizable` back out of it afterwards — so the answer
is given per selection, per mode, and nothing is stored. Nothing to migrate, nothing to strip from a
thumbnail or a published page. [ADR 0040].

Two things fell out of building it. A type that already declared handles keeps its own answer, which
is both honest — GrapesJS ships a ratio lock on `image` and `svg`, `plugins/Columns` gives its row
height and its cell width — and necessary: a Columns cell is a plain `<div>` by type, the same key a
Box has, so keying on type alone would hand it the bottom handle its plugin deliberately withheld.
And the policy is an allow-list where `text` gets width but never height, for the reason
`elementStyleFor` already writes `width` and never `height`: a frozen height clips the longest
plausible customer value.

**One test was thrown away for being vacuous.** Asserting that a declared value passes through the
listener untouched passes just as well with the plugin *unregistered*, since the event payload is
then simply whatever was handed in. Pairing it with the gated case is what made it a claim about this
listener; eight of the nine now fail without the plugin, which is the only reason to trust them.

## 2026-08-24 · Constraints that store nothing

Per-axis constraints — Figma's *constraints*, Wix Studio's *docking* — with five states per axis:
pin start, pin end, stretch, centre, scale. The Style panel's Position group grows a two-row control
for them, one row per axis, and it appears as soon as an element is positioned.

**The question that had blocked this for two roadmap cycles turned out to have a measured answer:
nothing needs storing.** `ROADMAP.md` assumed a constraint was authorial intent CSS cannot
round-trip, and therefore an attribute, a schema decision and a rule about whether the render path
may parse it. A headless probe wrote all five states into a real `#id` rule and read all five back
distinguishably — `margin-inline` included, which is neither expanded into longhands nor dropped and
reaches the published CSS intact. So the mode is recovered from the declarations themselves: no
attribute, no schema change, and nothing on a published page to parse. [ADR 0041].

**One bug got past the unit tests and was caught in a browser.** `stretch` and `scale` are the same
*shape* — both edges pinned, size derived — and the unit is the only thing separating them. Centring
writes `left: 0`, which `parseLength` reports as unitless, so the unit resolver answered `%` and the
next stretch came out proportional, reading back as a scale. The fix is semantic rather than a patch:
the units *are* the meaning of those two modes, so stretch always writes px and scale always writes
`%`, whatever was asked for. The round-trip test had pinned `px` and never produced the collision; it
now runs every mode in both units.

Two smaller course corrections while building it. `UndoManager.stop()` around a single write does not
coalesce anything — it *suppresses* the entry, making the change un-undoable; that pattern exists in
`FREE_POSITION_ELEMENT_COMMAND` only because it writes to two components. And the planned GrapesJS
plugin was deleted before it existed: the logic is pure and the control is rendered by the panel, so
there was nothing to initialise. `src/constraints/` is a domain module beside `layout/` and
`animation/`; the pad sits under `StyleManager/controls/`.

## 2026-08-24 · Two resizer units, corrected on the way out

The resizer's two inherited unit faults are fixed. GrapesJS' `convertPxToUnit` has no `rem`/`em` case
at all — they fall through to a branch that rewrites the unit to px, so a rem-authored size silently
became px-authored after one resize, in a Tailwind codebase where rem is the common unit. And `vh`,
`vmin` and `vmax` divide by bare `window.innerHeight`, the *editor* window, while `vw` correctly uses
the frame's: a 100px resize wrote `13.889vh` instead of `11.848vh`, an error that moves with the
editor window size rather than being a fixed factor.

Both were correctable on the same event family that decides resizability in the first place.
`updateTarget` triggers `component:resize:update` and then does `!styleUpdated && updateStyle()`, so a
listener calling `updateStyle(custom)` **replaces** the write rather than racing it — and the payload
carries `rect`, the pixel dimensions, which is what makes even `vh` recoverable after GrapesJS has
already miscomputed it. The correction recomputes against the canvas document's own window and root
font size, which is the entire point.

`ch` is deliberately left as px: its basis is the advance width of a digit zero, unmeasurable without
laying out text, and a guess would be worse than the honest fallback. `auto` is passed over untouched
— `keepAutoWidth` preserving `auto` rather than freezing it is Figma's *Hug contents* arriving free
from upstream, and converting it to a length is the one thing this must never do.

**Two of the new tests had to be rewritten for claiming too much.** Both passed, and both passed for
the wrong reason: a headless editor has no canvas element, so the listener bails before reading any
unit — which made "leaves a px-authored width alone" true without exercising a single conversion. They
now assert the bail-outs and say so, and the docblock states plainly that a correction on a real
element is browser territory the database-free route cannot reach.

## 2026-08-24 · The canvas stops undoing what the panel wrote

Constraints shipped a week's worth of care into a pure module, a pad and five states per axis — and
then the first drag threw it away. `dropStyleFor` emits `left` and `top`, so a right-docked element
came back as a start pin, a stretch as a start pin, a centring as a start pin. Two writers of the same
four declarations, disagreeing about the same document, on the surface a designer uses most.

The fix reads the mode once per gesture and writes only what that mode is made of. What took the
thinking was working out what *not* to write. `constraintStyleFor` states `width` for a start or end
pin and clears the axis margin unconditionally — both correct when a designer picks a mode, both
destructive from a gesture. The width would freeze into an unlayered `#id` rule that outranks every
Tailwind utility at every viewport permanently, which is the exact failure this plugin's `onStart`
override already exists to prevent; the margin clear would delete an author's own on every drag. So
`dragConstraintStyleFor` delegates and then selects keys **in**, never out, so a property that
function grows later cannot leak onto a drag.

The far edge moves by a delta between two computed insets rather than `frameSize - start - size`. The
derivation was the plan's, and it would have inherited two recorded measurement bugs — and because a
drag *writes* the result, a bordered frame would have shown the padding/border-box mismatch as a jump
on mouseup rather than a quiet round-trip drift. Reading no size at all is what makes it immune, to
rotation as well.

**The cheap mid-drag write turns out to be unavailable, and the reason is the whole design.** Writing
only `left` per frame on an element whose rule still says `right: 40px` leaves it over-constrained
with `width: auto`: the browser honours both edges and visibly *stretches* the box under the cursor
for the entire gesture. Mid-drag and final therefore emit the same declarations.

A centred axis is immovable, which is the decision rather than an oversight — `margin-inline: auto`
carries no offset to move, demoting to a pin destroys the intent silently, and encoding the offset as
asymmetric insets reads back as a stretch. `hasCompetingAnchor`'s house rule settles it: a false
negative costs a nudge the designer sees, a false positive is the failure that does not announce
itself. It will still read as broken, so it is written down.

**And one new test claimed too much, again.** "Does not resize while it is being dragged" was written
against the docked fixture and passed against the *unfixed* plugin: that element carries an explicit
`width: 120px`, so there was nothing to stretch. Retargeted at the scaled one — `width: auto`, both
edges pinned — it fails with the fix reverted, as do four of the other five. The sixth covers undo
coalescing, which this did not touch, and now says so.

**And the new fixtures broke a spec three doors down.** `projectWithBoxedHeading` is shared by four
e2e specs, and `layers-hotkeys` asserts the layer tree has exactly four rows and indexes into it by
position — so three more elements in the shared project failed all seven of its tests. The fix is not
to update its count, which would only re-arm the trap for whoever adds the next fixture element: the
builder now takes `constrained`, opt-in, and only the **template** takes it. The invitation the Layers
specs drive is built from the same builder and keeps its four-row tree.

Two claims in the Workstream D plan were checked against the GrapesJS source while here, and one was
wrong: core's `tlb-move` passes `guidesInfo: 1` itself, so its distance labels are already rendering
on every designer drag. That phase is mostly *suppression*, not enablement.

## 2026-08-24 · Eleven red tests, and none of them was the test's fault

The e2e suite had eleven failures nobody had triaged. All eleven were fallout from Phase 1, and each
cluster was a different way for a change to break something at a distance.

**Three were a real accessibility bug.** `SidebarResizer` hard-coded
`aria-label="Resize the panel"` while there was one panel to resize; Phase 1 gave the inspector a
resizable edge with the same component, and there were suddenly two separators with one name. A
screen-reader user heard it twice with no way to tell which, and `getByRole("separator", { name })`
matched both. `label` is now a **required** prop — only the caller knows which panel it is. The shape
generalises and is recorded in `RISKS.md {#duplicate-aria-label}`: a component that names *itself* is
correct right up until it has a second instance, and the a11y regression is silent while the test
failure reads like a selector problem.

**Eight were the Style panel's default arrangement.** Design mode became the default, so *Typography*
and *Decorations* stopped existing outside the CSS tab — and `font-picker` and `dresscode`, neither of
which is about the panel, both navigate through it to reach a field. Two further traps surfaced while
fixing them, and both had the same signature: **green in isolation, red in the run.**

`sectorMark` appends "Set on this breakpoint" to a group header once anything in it is set, so an
exact name match on `Text` passes against a clean fixture and fails the moment a test picks a font —
including for every test after it, since the picker's own save persists into the shared invitation.
And `.gjs-custom-style-manager input` `.first()` used to find a bound `background-color`; Design mode
puts Position first, so it now finds the `Left` box and reads empty.

Both are the same mistake in different clothes — reaching into the panel by position or by an exact
string it never promised to keep. The locators moved to `tests/e2e/style-panel.ts` with the three
traps written on them, so the next arrangement change is one edit rather than a hunt.

## 2026-08-24 · Guides that were already being computed, and already being drawn badly

Snap guides ship. The surprise was how little of the work was the feature: snapping has always
worked — `Dragger.snapGuides` is unconditional, and `getElementGuides` emits six points per element
including both centre axes — and GrapesJS was **already drawing distance labels on every designer
drag**, because its own `tlb-move` passes `guidesInfo: 1`. The research doc had recorded the
opposite. So most of this was turning something off.

`skipGuidesRender` guards `renderSingleGuideInfo` and *not* the `dmode:active` trigger beside it,
which is the whole mechanism: GrapesJS computes every matched guide and publishes the full geometry
while rendering nothing. Declared once under `commands.defaultOptions` so it covers block drops too
— and it has to be a function that *transforms* options, because `Commands.run` calls it rather than
merging it; written as a plain object it would discard `target` and the drag would do nothing.

The overlay portals into the **global** tools element, which is already in the same canvas space
`getElementPos` reports guides in — so it does no coordinate maths at all. `size` draws, `sizeRaw`
labels, because a designer measures the design and not the viewport's zoom.

**And one measurement changed the design.** GrapesJS reports a match on *alternating* frames:
`[0,0,0,0,0,0,1,0,1,0,1,0,0,0,1,0]` over one snapped drag. It acquires the lock, the next frame
finds the pointer has moved on and releases it, and the frame after re-acquires. Mirrored literally
that draws a rule that strobes — which is part of why GrapesJS' own labels look like debug output.
A match now publishes at once and a miss only starts a 200ms timer.

Guides are designer-mode only, and that is correctness rather than taste: `dmode:*` fires for block
drops too, but those go through the flow Sorter, which inserts by tree position and throws the
dragged coordinates away. A rule there would promise a placement the layout will not keep.

**A third test caught claiming too much, in the same session as the other two.** "Does not leave
GrapesJS' own labels showing" passed against the *unfixed* config, because on any frame with nothing
matched `hideGuidesInfo()` leaves them hidden regardless. Asserted at one instant it was a coin
flip. It now samples every frame of a drag across the alignment, and fails with the suppression
reverted. The pattern across all three is identical: **a single reading of a system that alternates
proves nothing.**

## 2026-08-24 · The panel was saying everything twice

Design mode now reads like Figma's properties panel, and the change that did the work was not
spacing. Every value field already drew a glyph in its leading addon — `L`, `T`, `W`, `H`, from
`property-glyphs.ts` — and a text label sat above it reading "Left", "Top", "Width", "Height". Half
the panel's height was the second copy. Position was 373px and is 205px; Size was 213px and is 125px.

**Which fields may lose their label is not a new judgement**, and treating it as one is how it would
have gone wrong: it is exactly "does this render through `FieldValue`", because that is the only
field with a glyph. Asked in two places those answers drift, and the failure is quiet — a field with
a glyph *and* a label, or with neither. So the routing moved into a pure `fieldKindFor` and both the
renderer and the label rule read it.

**The rows did not agree on a height**, which is the part no amount of margin tuning fixes: 36px for
a value field, 32px for a select, 36px for a colour, **16px** for a slider, a 54px floor for a
stack. Two of those were defects whose intent had been written down and never took effect —
`InputColor` spread `className` onto `ColorPicker`'s wrapper, so `field-color`'s `h-8` sized a
wrapper and the field stayed 36px; and `field-composite` passed `size="sm"` to a bare `<input>`,
where it became an HTML attribute. The value field's own `h-8` was on the input while the group root
was hard-coded `h-9`.

**And nothing in this panel had an accessible name.** No `<label>`, no `htmlFor`, no `aria-label`
anywhere — so removing the visible label cost assistive tech nothing, and it is where that got
fixed rather than where it got lost. The glyph stays `role="presentation"`, because "L" is not a
name.

Groups no longer collapse. A designer opens this panel dozens of times a day and the state they want
is almost always "show me the fields", so every session began by expanding the same ones again — and
an always-open group needs no animation, no remembered state, and no first-mount `defaultValue`,
which is the exact thing the accordion had got wrong badly enough to need its own regression test.
That test is gone with the bug; what replaced it is the property it was really protecting.

The set-here signal moved into type colour: a section header is solid when something in it is set
here, dimmed when set on another breakpoint, muted when set nowhere. That is why Figma's *Stroke*
and *Effects* recede while *Position* and *Fill* stay present — the panel says where the work is
before a word of it is read.

**The DOM-order trap took a third victim, in a spec already carrying a warning about it.** With every
group open, `dresscode`'s `.first()` bind button started finding Text's `color` rather than Fill's
`background-color`, and the failure surfaced as unpainted swatches — pointing nowhere near the cause.

**And a fourth test passed in isolation and failed in the suite** — the same signature as the other
three, from a new cause. Rewriting a spec's setup, I waited on a Design section header before
clicking through to CSS mode. But the chosen mode lives in `localStorage`, so a run arriving already
in CSS renders accordion sectors and that header never appears. The wait was coupled to state it did
not control. It now waits on the mode switcher, which exists in both arrangements and is the thing
it was about to click anyway.

Four instances this session, and the through-line is sharper than "flaky test": **a single reading
of something that varies proves nothing**, whether it varies by frame, by fixture, by DOM order, or
by remembered state.

The honest cost: all nine groups open is ~2470px against 888px with seven collapsed. Figma stays
short by showing only the sections a selection needs, which this does not do. If the scroll becomes
the complaint, contextual groups are the answer, not collapse.

## 2026-08-24 · The editor gets Figma's entry, not just its pieces

Free drag, resize, constraints and snap guides all existed — behind three deliberate acts: turn the
mode on, right-click, *Free position*, then drag. Figma's model is the inversion: free position is
the default state, drag always moves, flow is the opt-in. Four changes, one ADR.

**A drag converts what it needs.** Hook A now runs the measured conversion on the one refusal that
is convertible — and the ordering of `freeDragVerdict` is what makes one gate enough, because every
check `canFreePositionNow` would refuse runs *before* `not-positioned`. Everything else still falls
through to the Sorter: locked, in-repeat, fluid, fixed, multi-select are states a gesture must not
silently change. Undo is two entries on purpose; the coalescing alternatives both lose (a suspended
undo tracker leaks past a cancelled gesture, and the drag's writer emits edges only, so a merged
entry would strand a half-conversion).

**The `position` radio became the question it was answering.** Four CSS keywords no design tool
shows are now one *Free position* switch; `relative` and `fixed` live in the CSS tab. OFF writes an
**explicit `static`** — a cleared declaration cannot beat a Tailwind class, and a switch that
visibly fails to switch is worse than a spare declaration.

**Default ON, and the premise was checked before the code was written.** The plan assumed headless
`load` fires and budgeted unit-test churn for it. A probe test said no — `ready` requires
`readyCanvas`, which headless never sets — so the runner cannot touch the render path or a single
headless test *by construction*, and the churn evaporated.

**And removing ceremony uncovered a race the ceremony had been hiding.** Every e2e test used to
click the mode toggle; the click's round-trips let the frame finish resizing to its device width.
Without them, a right-anchored element measured its "before" geometry at an intermediate width —
`right: 40px` computes a different `left` at 300px than at 390px — and the failure moved between
tests from run to run. The fix is the settled-geometry wait `layers-panel` already taught. Fifth
instance this session of the same law: a single reading of something that varies proves nothing.

Arrows nudge 1px, Shift ×10 — `stepFor`'s own multiplier, so Shift means one thing in a field and on
the canvas — written through `dragConstraintStyleFor`, so a nudge is a 1px drag and inherits ADR
0042 whole: docks stay docked, scales stay proportional, centred axes refuse. No auto-free from a
keypress: a drag converting an element is visible, a keypress doing it would be a surprise.

## 2026-08-25 · Two complaints, and one of them was already built

A designer could not type `1.5s` into an animation duration, and could not exceed `2s` at all —
the numeric box beside each slider clamped to the slider's own range. And sequencing three elements
meant computing cumulative delays by hand, then redoing the arithmetic every time a duration changed.

**The second feature turned out to mostly exist.** `applyStagger` has always walked any
`[data-anim-stagger]` container's animated descendants in document order and offset each one — the
*panel* was the restriction, gating the control on `isCollection` so it appeared on repeat rows and
nowhere else. Finding that out was most of the work; the change is an un-gating plus the runtime's
membership rule extracted into something jsdom-testable, because the runtime is serialized with
`String(fn)` and its own copy has to stay inline.

The model is Framer's `staggerChildren` — overlapping starts from one interval on the parent —
rather than PowerPoint's "after previous", which chains to the previous element's *end* and reads as
a queue. Dominoes, not a conveyor.

**Typed times parse `ms` and `s` and may run past the slider**, up to a ceiling. Storage does not
change: bare canonical milliseconds, because three consumers each assume it — the runtime appends
`"ms"` itself (so `1.5s` would resolve to `1.5sms`), `applyStagger` `parseFloat`s the property it
just wrote (so `0.7s` would read as 0.7ms), and the published e2e pins `d:150`. The unit is an input
affordance, normalised once at the edge.

**The plan said two existing tests pinned the old bounds. There were four** — the loop-range test
also asserted that 18s on an entrance clamps to 2s, which is now false and correct. And commit 1
quietly invalidated a comment in commit 3's neighbourhood: the preview's settle timer was a flat
4.5s, justified as comfortably exceeding "2s duration plus 2s delay". At 30s that would drop an
element out of its own animation halfway, so the cap is derived now.

**And an e2e claim had to be abandoned rather than weakened.** The obvious test for the group
preview — press play, watch each row flip to `entering` in turn — cannot be written: a
`MutationObserver` on `data-anim-state` inside the canvas fires for the write and reports the
attribute already gone. It does that for the *existing* single-element play button exactly as much,
so whatever strips it predates this work. Asserting it would have been asserting the harness. The
editor tests read `--ain-dl`; the published-page test reads computed `animation-delay`, where the
whole chain is live. Written down in `RISKS.md` so the next person does not spend the afternoon I
did discovering it.

## 2026-08-25 · The container decides the gesture

The user's report read as one bug — "in designer mode it auto-converts to absolute but the size
was not retained… in layout mode it should look like GrapesJS default, in freeform mode move
freely" — and unpacked into four, plus an architecture correction.

**The architecture first.** ADR 0045's convert-on-any-drag had the right direction and the wrong
scope: Figma has no global designer mode — *the container decides*. A container is now layout
(dragging a static child re-orders through the flow Sorter, insertion placeholder and all — the
gesture 0045 removed globally is back where it belongs) or freeform (children absolute, drags move
freely, conversion scoped there). The direct parent decides, because the Sorter reorders within the
direct parent's children and nothing else honestly owns the question. The mode is
`data-srg-freeform` — the first stored intent attribute in the positioning system, because a chosen
mode with nothing converted yet is the one thing CSS cannot express — plus a derivation fallback
(one absolute child makes a container behave freeform) that keeps every pre-attribute document
working with no migration.

**The size bug was three bugs.** Margins were never cleared — CSS `left`/`top` offset the *margin*
edge, so an `mt-8` element dropped 32px at the moment of conversion. Height was never written, so
flex-stretched boxes collapsed; `snapshotsHeight` now pins the rendered height for everything
except text, the same asymmetry the resize policy already encodes. And the parent's `aspect-ratio`
was written only when the *last* in-flow child left — but a partial collapse is just as fatal, and
the measurement proved it: freeing one of three children shrank the parent, and the freed element's
own just-written percentages re-based against the smaller box — it rose 29.7px and lost 40% of its
height in the same frame. After the fixes: top 372.02 → 372.00, height 24 → 24.

**And the undo model was wrong, in writing, since ADR 0045.** `um.stop()` does not coalesce — it
*suppresses*: backbone-undo's `addToStack` begins `if (stack.track && …)`, so the conversion's
parent write was never recorded and silently survived every undo. Nobody noticed because the test
polls only the child. The real batching is GrapesJS's magic fusion — tracked writes in one
synchronous callstack share a fusion index, and `undo()` defaults to undoing the whole group — so
the container toggle batches N children + frame styles + the attribute into one honest ⌘Z with no
tracker suspension at all, and the per-element conversion's undo now genuinely un-frames the
parent. The e2e that pins it is the tripwire for the next GrapesJS upgrade.

One assertion has now flipped twice across ADRs 0045 and 0047 — the selection grip on a static
element — and its comment records the history, because a test whose meaning changed twice without
a paper trail is how the next person breaks it confidently.

## 2026-08-25 · The drag finally shows its work

A flow drag's only affordance was the stock green caret — drawn with a border trick and throttled
to ~10Hz by a second rate limiter stacked on the sorter's own — and nothing followed the cursor at
all, because GrapesJS preventDefaults the native drag and its ghost API is dead code. The fix is
ADR 0043's move repeated: `sorter:drag` already publishes the container, every child's rect
measured in canvas space, the placement and the pointer at ~50Hz — take the numbers, leave the DOM.

Three pieces. **The indicator**: a 2px rounded bar with Figma's end-cap dots at the insertion
edge, an inset rect for drops into empty containers — one persistent element whose geometry
transitions at 130ms ease-out, so it slides between slots instead of teleporting. **The ghost**:
an abstract card at the dragged element's true size (capped — an uncapped section would be a
windshield over the very slots being aimed at), a name chip, no transitions, because functional
motion tracks the pointer 1:1. Abstract deliberately: the element's styles live inside the iframe,
and an in-frame pixel clone would inject content nodes the thumbnail paths could capture. **The
lift**: the held element recedes to 40% via a transient attribute and one paint-only canvas rule.

Two traps found in core while building. The Layers panel's sorter fires the same event names — so
nothing here reacts until a *canvas* drag opens a gate, and the stock placeholder's suppression is
scoped to the canvas tools layer because core's Layers placeholder shares the class. And the
Blocks panel uses native HTML5 drag, which a simulated pointer cannot arm across an iframe — its
e2e drives the editor's event bus instead, and says so in its docblock rather than pretending to
be a drag.

Blue, not fuchsia: this codebase already speaks two accent languages — blue for drop targets
(EmptyState's dashes), fuchsia for alignment (snap guides) — and the indicator is the solid
completion of the sentence EmptyState's dashes begin.

## 2026-08-25 · The funnel, the free launch, and the form the designer arranges

The v1 launch (September 1st) work, landed as one piece because the three halves meet in the
middle: an anonymous visitor's first contact is a designer's form, and what it costs them is
nothing.

**The funnel.** A signed-out visitor on a `/marketplace` listing no longer bounces to `/login` —
the CTA leads to `/start/[slug]`, a step-by-step form of the template's content fields (one
designer section = one step), rendered from a new schema-only endpoint that serves declarations
and never `data`. Answers wait in a localStorage draft; "Create my invitation" is where the
account happens, and the return trip auto-creates the invitation through `from-template`, whose
new optional `contentValues` is sanitized server-side against the template's own declarations.
Image fields defer to the Content tab — a public page has no asset library to offer.

*Worth remembering:* building the funnel exposed that **registration had never signed anyone
in** — Payload's user-create sets no token cookie, only `/users/login` does, so every registrant
landed on a redirect the panel bounced straight back to the login form. The auth provider now
authenticates right after creating the account, and the `?to=` return path survives both auth
forms and their cross-links.

**The free launch.** "Free for new users, no time limit" was already structurally true — no
subscription row means the default Free plan, which is perpetual — except that `included`
templates 402'd the very user the funnel baited. The launch offer is one field on the seeded
Free plan (`marketplaceAccess: true`), ended later by one operator edit of the live row, with
the floor (`FREE_FALLBACK`) unchanged and the divergence pinned by a test. No coupons, no comped
rows, nothing to sweep. → [ADR 0049](./decisions/0049-launch-free-access-through-the-default-plan.md)

**The form layout.** The designer's "onboarding editor" turned out to be mostly already built —
the grouped drag view *was* the layout editor — so what shipped is the missing section-level
authoring: move/rename a whole section (order stays derived from field order; a section move is
a block-move through the existing `reorder` primitive), a per-group description, an optional
half-width per field, and a *Preview form* sheet that renders the literal customer component
against the live field list. One shared renderer now feeds the panel form, the wizard and the
preview, with the input widget injected per surface.
→ [ADR 0050](./decisions/0050-form-layout-is-field-metadata-plus-one-reserved-layout-entry.md)

## 2026-08-25 · One env file, a host-side tunnel, and font previews in production

Configuration collapsed from three files into one `.env` beside the compose files, with every key
prefixed by the service that consumes it and `docker-compose` mapping each onto the name the service
actually reads. `cloudflared` left the stack — Cloudflare runs on the host now, and the stack
publishes exactly one port, bound to `127.0.0.1`. `apps/font-source` got its first Dockerfile and is
served at `/fonts/*` through the web app's middleware. And the web image stopped needing any
build-time configuration at all: `NEXT_PUBLIC_SERVER_URL` was deleted outright and `SITE_URL` became
runtime. → [ADR 0051](./decisions/0051-the-tunnel-moves-to-the-host-and-one-prefixed-env-file-configures-everything.md)

*Worth remembering:* `NEXT_PUBLIC_SERVER_URL` was **never read by the browser** — `client-sdk.ts`
already used `window.location.origin`, and `proxy.ts` rewrites `/api/*` at request time. It was a
build-time dependency on a value nothing consumed, and the classic failure it caused (an image
shipping a bundle that points at `localhost`) is now structurally impossible rather than merely
documented. The other half of that lesson: a literal rename to `WEB_NEXT_PUBLIC_*` cannot work,
because Next inlines only names that *begin* `NEXT_PUBLIC_` — hence two names per variable rather
than one.
