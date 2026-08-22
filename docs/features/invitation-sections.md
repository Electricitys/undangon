# Invitation sections — countdown, agenda, gallery, location, share

> The five blocks that fill the rest of the invitation reading order, and the one rule that
> decided which five they are.

## The rule: does markup fail?

`BLOCK_ROLES` (`apps/api/src/collections/Blocks/roles.ts`) names **fifteen** sections an
invitation is made of, in reading order, and it is the vocabulary the marketplace, the Library
panel and the AI generator's section planner all speak. Before this, only four had a block behind
them: cover, rsvp, wishes, gift.

The filter was not "fill the other eleven". It was the rule `RUNTIME_BLOCK_FOR_ROLE`'s own
docstring already states — *"every other role is presentational and gets generated"* — applied
honestly:

| Block | Role | What markup cannot do |
|---|---|---|
| **Countdown** | `countdown` | A ticking clock needs a `script`. There is no partial version. |
| **Agenda** | `agenda` | The schedule is the customer's data → a repeater. *Add to calendar* needs a computed URL. |
| **Gallery** | `gallery` | A lightbox needs a `script`; the photos are the customer's data. |
| **Location** | `location` | Core `map` renders headlessly, but **its address cannot be bound**, so a customer could not change their own venue. |
| **Share** | `other` | Clipboard, plus a URL that must have the guest's capability code stripped. |

Everything else — hero, story, quote, footer, divider, a couple's profile pair — is a plain
Tailwind tree with `data-variable` bindings. Those ship as **seeded marketplace fragments**
(`apps/api/src/seeds/blocks.ts`), not plugin code: the `blocks` collection, the Library panel and
`insertBlockFragment` already existed and seeded nothing, and a fragment is editable and sellable
by a designer where a plugin is neither.

**Script or repeat needed → a plugin. Neither → a fragment.**

## Where they live, and why not beside the other four

`packages/editor/src/plugins/{Countdown,Agenda,Dresscode,Gallery,Location,Share}/`.

The four existing section blocks live in `apps/web`, and **`apps/web` has no vitest** — only
Playwright. That is why cover/rsvp/wishes/gift have zero unit tests, and it is how the
HTML-string 500 shipped. `Columns` and `VideoEmbed` are in `packages/editor` and are tested
headlessly; none of these five makes an API call or imports anything client-side, so nothing
pinned them to `apps/web`.

Headless tests are worth more here than anywhere else: `grapesjs.init({ headless: true })` is the
same environment `renderProjectData` uses, so anything reaching for `DOMParser` throws in the test
instead of 500ing a published page.

## Dresscode — a palette the customer picks

`plugins/Dresscode/` shows the colours the couple asks guests to wear: one swatch per row of a
repeatable content field, with the colour's name under it.

A swatch is a plain `<div>` whose `background-color` is bound to the row — the ordinary bound-style
channel, nothing bespoke ([ADR 0038]). So the plugin registers **no component type and no script**:
`environments: ["editor"]`, and a published dresscode works with a plugin list of `[]` and with
JavaScript switched off. All it contributes is a Blocks entry and the `block:drag:stop` listener that
declares the field.

Two modes, exactly like the gallery's:

- the **Dresscode** block declares its own field on drop, agenda-style, so it works with no setup;
- `syncRepeatBlocks` registers a **`Dresscode: <label>`** entry for any repeater field that has a
  colour column, gated by `colorColumn` the way the gallery's is by `imageColumn`.

`apps/web/tests/e2e/dresscode.e2e.spec.ts` covers what a unit test cannot: that the browser *paints*
the computed style rather than merely carrying it, that it survives with scripting disabled, that the
canvas keeps the editor's own `id` on the element, and the authoring journey itself — unbind from the
Style panel, watch all three rows go transparent, re-bind from *This repeat → Warna*, and watch each
row come back in **its own** colour.

## The trap that changed the block template

**`attributes: { class: [...] }` silently destroys an attribute resolver on the same node.**

All four earlier blocks write their classes that way. Put a `data-variable` resolver in
`attributes` alongside it and the resolver is converted to a literal — and *that literal is what
gets saved* — while the rendered HTML still looks correct, so nothing catches it. Measured:

| how classes are declared | saved as |
|---|---|
| resolver, no classes | resolver ✅ |
| resolver + `attributes: { class: [...] }` | the literal value ❌ |
| resolver + `classes: [...]` | resolver ✅ |

`Component.initClasses` ends by lifting `class` out of `attributes` with a plain
`set('attributes', restAttr)` built from **already-evaluated** values, so the watcher drops its
listener and then sees a plain string.

**Rule: a node carrying an attribute resolver puts its classes in `classes`.** The countdown and
the agenda use `classes` throughout, so nobody has to remember which nodes are dangerous.
`packages/editor/src/render/attribute-resolver.test.ts` pins the **broken** case deliberately — a
GrapesJS bump that changes it fails there rather than by un-binding a shipped block.

The resolver itself works, including **per row** inside a `data-collection`
(`variableType: "currentItem"`), which is what *Add to calendar* needs.

## Countdown

Bound to `content.values.eventDate` out of the box, on a `data-target-at` attribute. Four
`data-countdown`-hooked units, each independently stylable, seeded with real `"00"` values — what
a guest with JS disabled sees, and what a designer measures against.

Three sibling state panels, and the **finished** one is real markup rather than a trait string: an
invitation stays up for years, so "the event has passed" is this block's long-run state.

Two things worth knowing:

- **The state hook lives on a child, never the root.** `ComponentView.updateAttributes` begins with
  `__clearAttributes()` and fires whenever the bound attribute re-resolves, so anything the script
  writes to the root is wiped — and `renderAttributes` never re-runs the script, so it would never
  be rewritten.
- **The interval is cleaned up by handle plus `isConnected`, not a boolean.** See
  [ADR 0013](../decisions/0013-naive-dates-carry-an-event-offset.md).

## Agenda

Repeater-driven, `agenda` by convention, and `ensureAgendaField` declares that field on
`block:drag:stop` with **two** default rows — never zero (which bakes `#<id>{display:none}` into
the saved stylesheet) and never one (which hits `rebuildChildrenFromCollection`'s early return,
the bug that publishes a customer's first row invisible).

⛔ **It can never be saved as a marketplace block.** `assertNoCollections` refuses any fragment
holding a `data-collection`. Consequences and the argument for accepting them:
[ADR 0012](../decisions/0012-runtime-sections-compose-with-repeats.md).

*Add to calendar* rides on per-row attribute resolvers on the anchor, so the script reads one
element and never walks the row. It emits a **Google Calendar URL**, not an `.ics` — see ADR 0013.

⚠️ The script must stay on the **block root**: `render/repeat-row-ids.ts` renames duplicate ids in
the rendered string but skips `<script>` bodies, while GrapesJS emits `querySelectorAll('#<id>')`.
A script inside the repeat would bind to row 1 only, silently.

## Gallery

**Static and sellable by default; composed with a collection on demand.** The type ships a grid of
`type: "image"` cards, so `serializeBlock` succeeds. A second panel entry, `Galeri: <label>`, is
registered by `syncRepeatBlocks` for each repeater with an image column and is the *same section*
with a collection in its grid slot. The lightbox script cannot tell the two apart. →
[ADR 0012](../decisions/0012-runtime-sections-compose-with-repeats.md)

- **The grid is deliberately outside `lockDefinitions`** — it is where photos are added, reordered
  and removed. A test asserts grid-and-cards mobile while heading-and-lightbox locked.
- **A card with no photo is hidden on a published page only.** GrapesJS exports its own
  grey-mountain `data:image/svg+xml` for an unset `image`, so four unchosen cards would publish as
  four grey holes. Same detection and `env` gate as the gift block's QRIS.
- **The lightbox stage is a plain `img` with no `type`.** A `type: "image"` would publish that same
  placeholder behind the overlay, and the DataSources plugin re-asserts the model's `src` after
  every attribute change, which would fight the script on the canvas.
- **Cards carry `tabindex="0"` and `role="button"`.** A bare `<figure>` is not focusable, so a
  keyboard user could not open the lightbox at all — found because the focus-restore-on-close had
  nothing to return focus to.

## Location

A **plain `iframe` the script fills**, not core `map`, and the address is a **bound text node** the
script reads with `textContent`.

Resolution order, and the order is the point: the visible bound node wins, the designer's
`address` trait is the fallback, nothing means no map and no link. **A map that disagrees with the
address printed above it is worse than no map.**

Three reasons not to build on core `map`:

1. **Click-to-load is impossible with it** — its constructor computes `src`, so the Google URL is
   in the published HTML and the browser fetches before any script runs.
2. `getMapUrl` **does not encode the address**, so a venue containing `&` corrupts its own query.
3. `parseFromSrc` writes `address`/`zoom`/`mapType` back *from* the URL, so setting `src`
   overwrites the designer's traits on the next load.

⚠️ The script writes `src` on the **element only, never the model** — a saved `maps.google.com`
`src` makes `ComponentMap.isComponent` claim the iframe as a core map on the next parse.

This supersedes the `srg-map-1` primitive, which is removed: it shipped an always-on third-party
request and its address could not be bound.

### It changed what the public pages had to say

`/privacy-policy` claimed data reaches third parties in **only three ways**. That was already
false — `srg-map-1` and `srg-video-1` make the guest's browser contact Google and YouTube
directly. There is now a fourth bullet for owner-placed embeds, stating plainly that such a party
is **not a sub-processor** (it does not process on our behalf), so Google is deliberately *not*
added to `/sub-processors`, which would imply a DPA that does not exist. `/cookie-policy` and
`/security` gained the matching detail. The claim is checkable: an e2e test asserts that opening
the page issues **no request to google.com**.

## Share

**The shared URL is rebuilt from origin plus slug, with `?to=` stripped by construction.**

A guest's code is a capability — `/security` states that whoever holds a guest's link can read
that guest's name and reply on their behalf. Forwarding `location.href` would hand that to a whole
group chat. `location.href.split("?")[0]` is also wrong: on `/i/<slug>/preview` it shares a
preview URL.

Rebuilding rather than filtering means there is no parameter list to keep in step, and it yields
the correct public URL even when a host is proofreading. Located by the `/i/` **segment**, not the
last one — the bug this found in `slugFromPath` (fixed in both the wishes and RSVP blocks), where
`/i/<slug>/preview` returned `"preview"`.

The clipboard code is a **copy** of the gift block's shape, not an import: a `script` is
serialized through `toString()` and evaluated with no module scope, so an imported helper
compiles, type-checks, renders, and throws at click time on the published page. A test asserts the
script carries its own `execCommand` fallback so nobody "de-duplicates" it.

Preview is **allowed**, unlike wishes and RSVP — those guard preview because they *write*, and
sharing writes nothing.

`role: "other"`, and **not** in `RUNTIME_BLOCK_FOR_ROLE`: that map means "never author this role as
markup", and `other` is a catch-all, so mapping it would be a wrong claim. `BLOCK_ROLES` has no
`share` value and adding one costs a Postgres enum migration plus the `_blocks_v` mirror. → noted
in [`../RISKS.md`](../RISKS.md)

## Repeat — the layout primitive that came with them

Not a section, but it shipped in the same pass and shares the collection machinery.

**One item, rendered N times.** `Columns` gives N *independent* cells; this gives N copies of one
template, so editing it once updates every copy — the rows are symbol instances
(`firstChild.clone({ symbol: true, symbolInv: true })`, done by GrapesJS). For a row of identical
markers, a three-up card grid, a decorative strip.

The count is a trait, and it works by **repointing the data source**: a `data-collection` iterates
`em.DataSources.getValue(path)` and has no other channel — a literal array is read for a `.path`,
finds none, and yields nothing. So a reserved `repeat` source holds `n1 … n12`, arrays of that many
empty objects, and the trait rewrites the path. It is injected on load and stripped on save, like
`guest`, because it is a constant. → [ADR 0014](../decisions/0014-a-repeat-template-item-is-never-unlockable.md)

### It is the *base* of a repeater, not a separate thing

The same block binds to a **data source** through the ordinary bind button — the one every
other binding uses — which switches it from layout mode to exactly what `Repeat: <label>`
does. So the workflow a designer actually wants is available: drop a repeat, style the item,
and bind it when a field exists, rather than having to declare the field first.

**It is the same picker, deliberately.** The `source` trait declares `canRef` (which puts the
bind button beside its label) and `bindOnly` (which makes the input read-only). A bespoke
dropdown was built first and thrown away: it could only ever list *content* fields, and two
affordances for one concept — "this comes from a data source" — is the drift this codebase
keeps being bitten by. Through the picker, a repeat binds to any source, not just `content`.

That also answers the objection `repeat-blocks.ts` raised when it rejected a generic repeater
control: an unresolvable field name renders **empty with no error anywhere**, so it must not
be typeable. `bindOnly` is a stronger guarantee than the dropdown was — there is no text
input at all.

Binding the item's children to *columns* needed no new code. `collectEnclosingRepeats` already
walks ancestors for a collection, resolves its `dataSource.path` to a content field, and offers
that field's columns as `currentItem` bindings. It only had to learn that this type counts as a
collection, which is now one shared `COLLECTION_TYPES` set rather than three
`type === "data-collection"` comparisons.

⚠️ **The trait *name* lives in `blocks/collection-item.ts`, not beside the binding hook.**
That hook is a client module — `useState`/`useEffect` — and the Repeat plugin runs on the
**server** render path. Importing one constant from it pulled React hooks into a Server
Component and 500'd every published page carrying the block. The e2e suite caught it, but
only because a spec loads a real published page; nothing in the type checker or the unit
tests would have.

Four behaviours worth knowing:

- **`applyCollectionBinding` is the single writer of `dataResolver`.** The block's own handler
  covers only the cleared direction. An earlier version computed the path itself by assuming
  `content.values.<source>`, which silently mangled a binding to any other source.
- **The `collectionId` becomes the bound field's name**, which is not cosmetic — it is what the
  picker matches on to offer that field's columns to the row's children.
- **Switching sources carries column bindings across**, by rewriting `collectionId` on every
  descendant resolver — driven off `change:dataResolver`, where Backbone's `previous()` gives
  the outgoing value. Column *names* are not invented: a column the new source lacks resolves
  to empty, as any unresolvable binding does.
- ⚠️ That rewrite reads through `dataResolverWatchers.getValueOrResolver("props")`, **not**
  `get("content")` — the latter returns the *resolved value*, so the obvious read/write round
  trip type-checks, runs, and rewrites nothing. A test caught exactly that.
- **`count` is ignored while bound** — the row count is the customer's data. The trait is
  labelled *Copies (layout mode)* because GrapesJS cannot hide a trait conditionally.

## Location

A **plain `iframe` the script fills**, not core `map`, and the address is a **bound text node** the
script reads with `textContent`.

Resolution order, and the order is the point: the visible bound node wins, the designer's
`address` trait is the fallback, nothing means no map and no link. **A map that disagrees with the
address printed above it is worse than no map.**

Three reasons not to build on core `map`:

1. **Click-to-load is impossible with it** — its constructor computes `src`, so the Google URL is
   in the published HTML and the browser fetches before any script runs.
2. `getMapUrl` **does not encode the address**, so a venue containing `&` corrupts its own query.
3. `parseFromSrc` writes `address`/`zoom`/`mapType` back *from* the URL, so setting `src`
   overwrites the designer's traits on the next load.

⚠️ The script writes `src` on the **element only, never the model** — a saved `maps.google.com`
`src` makes `ComponentMap.isComponent` claim the iframe as a core map on the next parse.

This supersedes the `srg-map-1` primitive, which is removed: it shipped an always-on third-party
request and its address could not be bound.

### It changed what the public pages had to say

`/privacy-policy` claimed data reaches third parties in **only three ways**. That was already
false — `srg-map-1` and `srg-video-1` make the guest's browser contact Google and YouTube
directly. There is now a fourth bullet for owner-placed embeds, stating plainly that such a party
is **not a sub-processor** (it does not process on our behalf), so Google is deliberately *not*
added to `/sub-processors`, which would imply a DPA that does not exist. `/cookie-policy` and
`/security` gained the matching detail. The claim is checkable: an e2e test asserts that opening
the page issues **no request to google.com**.

## Share

**The shared URL is rebuilt from origin plus slug, with `?to=` stripped by construction.**

A guest's code is a capability — `/security` states that whoever holds a guest's link can read
that guest's name and reply on their behalf. Forwarding `location.href` would hand that to a whole
group chat. `location.href.split("?")[0]` is also wrong: on `/i/<slug>/preview` it shares a
preview URL.

Rebuilding rather than filtering means there is no parameter list to keep in step, and it yields
the correct public URL even when a host is proofreading. Located by the `/i/` **segment**, not the
last one — the bug this found in `slugFromPath` (fixed in both the wishes and RSVP blocks), where
`/i/<slug>/preview` returned `"preview"`.

The clipboard code is a **copy** of the gift block's shape, not an import: a `script` is
serialized through `toString()` and evaluated with no module scope, so an imported helper
compiles, type-checks, renders, and throws at click time on the published page. A test asserts the
script carries its own `execCommand` fallback so nobody "de-duplicates" it.

Preview is **allowed**, unlike wishes and RSVP — those guard preview because they *write*, and
sharing writes nothing.

`role: "other"`, and **not** in `RUNTIME_BLOCK_FOR_ROLE`: that map means "never author this role as
markup", and `other` is a catch-all, so mapping it would be a wrong claim. `BLOCK_ROLES` has no
`share` value and adding one costs a Postgres enum migration plus the `_blocks_v` mirror. → noted
in [`../RISKS.md`](../RISKS.md)

## Repeat — the layout primitive that came with them

Not a section, but it shipped in the same pass and shares the collection machinery.

**One item, rendered N times.** `Columns` gives N *independent* cells; this gives N copies of one
template, so editing it once updates every copy — the rows are symbol instances
(`firstChild.clone({ symbol: true, symbolInv: true })`, done by GrapesJS). For a row of identical
markers, a three-up card grid, a decorative strip.

The count is a trait, and it works by **repointing the data source**: a `data-collection` iterates
`em.DataSources.getValue(path)` and has no other channel — a literal array is read for a `.path`,
finds none, and yields nothing. So a reserved `repeat` source holds `n1 … n12`, arrays of that many
empty objects, and the trait rewrites the path. It is injected on load and stripped on save, like
`guest`, because it is a constant. → [ADR 0014](../decisions/0014-a-repeat-template-item-is-never-unlockable.md)

### It is the *base* of a repeater, not a separate thing

A second trait, **Repeat over**, points the same block at a customer's repeater content field —
switching it from layout mode to exactly what `Repeat: <label>` does. So the workflow a designer
actually wants is available: drop a repeat, style the item, and bind it to a field once one exists,
rather than having to declare the field first.

Binding the item's children to *columns* needed no new code. `collectEnclosingRepeats` in the
binding picker already walks ancestors for a collection, resolves its `dataSource.path` to a content
field, and offers that field's columns as `currentItem` bindings — it only had to learn that this
type counts as a collection, which is now one shared `COLLECTION_TYPES` set rather than three
`type === "data-collection"` comparisons.

`repeat-blocks.ts` once rejected "one generic Repeater plus a field-select trait", and that objection
was sound: an unresolvable field name renders **empty with no error anywhere**. What makes it safe
here is that the control is a **`select` fed from the declared repeater fields** — a name that does
not exist cannot be chosen, and scalar fields are never offered. `syncRepeatSources` refreshes the
options from the same provider effect that rebuilds the `Repeat:` entries, so the two controls cannot
disagree about which fields exist.

Three behaviours worth knowing:

- **`count` is ignored while bound** — the row count is the customer's data. The trait is labelled
  *Copies (layout mode)* because GrapesJS cannot hide a trait conditionally.
- **Switching between fields carries the column bindings across**, by rewriting `collectionId` on
  every descendant resolver. Column *names* are not invented: a column the new field lacks resolves
  to empty, which is what an unresolvable binding does everywhere.
- ⚠️ That rewrite reads through `dataResolverWatchers.getValueOrResolver("props")`, **not**
  `get("content")` — the latter returns the *resolved value*, so a naive read/write round trip
  silently rewrites nothing. A test caught exactly that.

- **A deleted field does not clear a Repeat pointed at it.** The option vanishes and the section
  renders empty; silently rewriting `source` would lose the designer's layout with nothing to explain
  why.

⛔ **It cannot be sold either**, but for only *one* of the two reasons `assertNoCollections` exists:
its `selectorsAdd` styling is still wiped when the second row renders. The other reason — a buyer
with no content-field definitions — does not apply, since the `repeat` source is everywhere. The
guard had to name the type explicitly, because `srg-comp-repeat-1` *extends* `data-collection` and
would otherwise have slipped past the string comparison by accident.

### The template item cannot be deleted, in any repeat

A `data-collection` holds exactly one item and losing it is unrecoverable — the collection never
self-heals and the next save emits `components: [undefined]`. GrapesJS defends it with
`removable: false, draggable: false` defaults, **but the block-lock button undid them**: the unlock
walk handed `{ draggable: true, removable: true, copyable: true }` to every descendant, and the
gallery's grid is deliberately unlocked, so it went straight into the collection.

Now: one shared `repeatItemDefinition` sets all three explicitly (`copyable` is a real gap — not a
GrapesJS default), and `setSubtreeLocked` never unlocks a collection item while still descending
into it, so the *container* is fixed and the row's contents stay editable.

## Where things are

- **Blocks:** `packages/editor/src/plugins/{Countdown,Agenda,Gallery,Location,Share,Repeat}/`
- **The shared item guarantee:** `packages/editor/src/blocks/collection-item.ts` + `blocks/lock.ts`
- **Shared date policy:** `packages/editor/src/datetime/naive-datetime.ts`
- **The binding fence:** `packages/editor/src/render/attribute-resolver.test.ts`
- **Registries:** `packages/editor/src/spec/component-types.ts` (types + roles),
  `apps/web/components/pages/editor/runtime-plugins.ts` (all three environments)
- **Generator seeding:** `RESERVED_FIELDS_FOR_TYPE` in `packages/editor/src/spec/assemble.ts`
- **Starter fragments:** `apps/api/src/seeds/blocks.ts`
- **Tests:** a `*.test.ts` beside each plugin, plus
  `apps/web/tests/e2e/{sections,gallery}.e2e.spec.ts`

## Not built, deliberately

- **A `share` role.** Waiting on a migration cut for another reason.
- **An `.ics` alternative** for Apple Calendar users. The seam is a `calendarProvider` trait.
- **A first-class event date on `invitations`.** The countdown binds to a content field instead,
  which is enough — and a real column should carry its offset explicitly rather than inherit a
  default. → ADR 0013.
- **Ticketing.** No event, ticket, price-tier or attendee model exists and the payment gateway is
  not built, so a "ticket landing page" could market but not sell. That is a commerce-model
  question, not a block one.
