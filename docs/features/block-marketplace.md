# Blocks and block packs

*Last verified 9 Aug 2026.*

A **block** is one ready-to-drop section of an invitation — a cover, a gallery, an RSVP
form, a footer. It is the second sellable unit in the marketplace, alongside whole
templates, and a **block pack** is a matching set of blocks sold as one purchase.

The reason to have them is the unit. A template is all-or-nothing: a customer who likes
one designer's cover and another's RSVP has no way to combine them, and a designer with
one excellent gallery section has nothing to sell. Blocks make both possible.

Everything below rides the rails the template marketplace already laid down — the same
`listing` group, the same three sale models, the same `orders → licenses` provisioning,
the same append-only usage ledger. **Almost none of the new work is in commerce.** It is
in the editor, and in one file's worth of CSS normalisation.

---

## 1. The two invariants

Get either wrong and the feature ships broken in a way that only shows up on a published
page, in somebody else's invitation, weeks later.

### 1.1 `components` is an array of definition objects, never an HTML string

GrapesJS parses a string `components` lazily, through `ParserHtml` → `DOMParser`.
`DOMParser` does not exist in Node. So a block whose `components` is an HTML string
renders perfectly in the editor canvas — where there is a DOM — and **500s the published
route** the moment somebody drops it onto a real page. Nothing parses a component type
that is never instantiated, which is why the failure hides until a customer finds it.

This is the same trap that forced the runtime cover/RSVP/wishes blocks to be rewritten as
component definitions (commit `843b533`, [ADR 0007](../decisions/0007-block-fragments-no-html-strings.md)).
The old `blocks`
collection schema encoded precisely the wrong thing: `content: { type: 'string' }`.

Enforced in three places, because one enforcement point that can be bypassed is none:

| Where | What |
|---|---|
| `packages/editor/src/blocks/validate.ts` | `assertNoHtmlStrings` walks the whole tree, not just the root |
| `apps/api/.../endpoints/blocks-update.ts` | zod types each component as a record, rejecting a bare string |
| `apps/api/.../Blocks/fragment-schema.ts` | the column's JSON schema types `components` as an array of objects |

The serializer calls the validator on its own output too. It cannot itself emit a string —
but a custom component type's `toJSON()` can, and that is exactly the case nobody would
think to check.

### 1.2 A block's CSS is self-contained and collision-free

GrapesJS keeps styles in one project-level sheet keyed by selector, and the selectors it
generates for individually-styled elements are **ids** (`#i3fk`) that are unique only
within the project they were minted in. Lifting that sheet verbatim into a block produces
two failures:

1. Dropped into a host project, an id can collide with the host's own.
2. Dropped **twice into the same project**, the block collides with *itself* — both copies
   claim one id, so restyling one restyles the other.

The second is not an edge case. A block is multi-instance by definition, and using a block
twice is the first thing a customer does with one they like.

So `serializeBlock` normalises **at save time** rather than patching at insert time:

- every id-keyed rule is rewritten as a **class**-keyed rule under a block-scoped namespace
  (`.<slug>-<n>`);
- those classes are written onto the components' `classes`;
- the ids are dropped, so GrapesJS mints fresh ones per instance.

Class-based rules are left exactly as authored — classes are already shareable, and
re-adding an identical rule on insert is a no-op (`insertBlockFragment` dedupes by selector
plus media context, and the host wins on an exact collision).

A rule whose selector references anything *outside* the subtree (`.page-shell .cover`) is
deliberately left behind. It belongs to the host page, and exporting it would sell styling
the designer did not mean to sell.

Round-trip coverage lives in `packages/editor/src/blocks/blocks.test.ts`, including the
assertion that matters most: serialize → insert into a fresh project → `getHtml()`/`getCss()`
**headless**, which is the call that fails if 1.1 was violated.

---

## 2. The fragment format

Stored on `blocks.content` (jsonb), defined in `packages/editor/src/blocks/types.ts` and
schema'd in `apps/api/src/collections/Blocks/fragment-schema.ts`.

```ts
{
  version: 1,
  components: ComponentDefinition[],  // never a string
  styles: StyleRule[],                // already namespaced
  fontFamilies: FontFamily[],         // only those the styles reference
  assets: { src, mediaId? }[],        // provenance only
}
```

`additionalProperties: false`, same closed-envelope discipline as
`Templates/field-data-schema.ts` — and the same trap: a key that is not in *both* this
schema and the endpoint's zod schema is silently stripped on save. This repo has been
bitten by that twice already (`state`, `guestMessages`).

**Deliberately absent: content-field definitions.** A block never contributes to
`dataSources[content].schema`. Field `name` identity is immutable in the content-fields
contract, so merging a foreign block's fields into a host template has no safe collision
resolution. A sold block binds to whatever fields the host already has, or to nothing.

A block may **reference** platform component types (`srg-comp-rsvp-1`, `srg-comp-wishes-1`,
`srg-comp-cover-1`) — those are registered in all three environments by
`runtime-plugins.ts`, so they survive the headless render. A block may never *define* a new
component type; the type registry is code, not data.

Fonts are not written directly. `projectData.fontFamilies` is produced on `project:get` by
the font-picker plugin from its own map, so assigning to it does nothing — `insertBlockFragment`
fires `font:selected` instead, which is that plugin's actual entry point.

---

## 3. Who may do what

| | Save a block | Sell one |
|---|---|---|
| Any signed-in user | ✅ | ✗ |
| Designer (`roles` includes `designer`) on a plan with `canSellTemplates` | ✅ | ✅ |

This split is the one place blocks differ from templates. Saving a section for reuse across
your own invitations is an ordinary editing convenience, so `blocks.create` is plain
`contentCreate`. Selling is gated twice, in `PATCH /blocks/listing/:id`: the **role** says
this is a designer account (403 `needs_designer_role`), the **plan** says their subscription
includes selling (402 `needs_plan`).

Because anyone can create blocks, they are capped: `plans.features.maxBlocks`, enforced by
`enforceBlockQuota`. Without it the free tier is an unbounded row-per-click write surface.
The `20260809_132924_blocks_marketplace` migration backfills every pre-existing plan to the
floor, because `planEntitlements` reads a null limit as *unlimited*.

`canSellTemplates` keeps its name although it now gates blocks and packs too. Renaming a
plan feature is a migration under live subscribers for no behavioural gain; if pricing ever
wants a blocks-only designer tier, split it then.

---

## 4. How a paid block stays paid

Two doors, both locked, because either one open is a free block.

**The read path** — `blocks.content` has a field-level access gate
(`Blocks/content-access.ts`), so `GET /blocks` and `GET /blocks/library` return title, role,
cover, model and price for every listed block while withholding the fragment on the ones the
team may not use. This is what makes "browse everything, buy in the canvas" safe *by
construction*: there is no second projection to keep in step.

**The use path** — `POST /blocks/use/:id` is the only way to obtain a fragment. It resolves
reachability first (a private block belonging to someone else 404s rather than advertising
itself as purchasable), then entitlement, then returns `content` and appends a usage row.
On refusal it returns **402** with the code, model and price inside `errors[0]` — not beside
it, because `@payloadcms/sdk` discards every other top-level key on a non-2xx.

> There is deliberately **no** `GET /blocks/public/:slug` returning `content`. Templates have
> one, because `/t/[slug]` renders a whole template page server-side, and it is the accepted
> leak in the marketplace ([`../RISKS.md`](../RISKS.md#priced-template-lift)). Nothing needs to render a block
> standalone, so the equivalent hole is simply not opened.

### The entitlement question

`utils/block-access.ts#resolveBlockAccess` — same shape and ordering as
`resolveTemplateAccess`, down to the `via` it returns. Admin → own team → `free` →
`included` (checks `marketplaceAccess`) → `exclusive` (checks the licensed set) → fail
closed.

`licensedBlockSources` returns `blockId → packId | null` and is memoized per request. It
unions **two** sources: blocks licensed in their own right, and blocks belonging to a pack
the team holds a licence for. A direct licence wins over a pack one — it is the more
specific fact, and the royalty basis differs.

---

## 5. Packs: membership is resolved live

Buying a pack writes **one** licence row, against the pack. It does not fan out into one
licence per member block. Two consequences, both wanted:

- Provisioning stays one row, so the idempotency that makes a double "mark paid" safe is the
  same unique `licenseKey` every other purchase uses.
- **A designer who adds a block to a pack gives it to everyone who already bought that
  pack.** With a fan-out, past buyers would silently get less than new ones and there would
  be nothing to reconcile against.

The second is a product decision, not a side effect: it is the designer's own pack, and "the
pack keeps growing" is a reason to buy one.

The cost is that a grant is never materialised, so `block-usages.blockPack` exists to record
which pack justified a use — otherwise a royalty report could not tell a block bought alone
from the same block reached through a bundle, and those are priced differently by definition.

Pack listing validation (`BlockPacks/listing.ts`) adds two rules that are about the *offer*
rather than the artefact: at least two members, and no member priced at or above the pack.
A pack of one is a block with a different price tag; a pack dearer than its parts is a
strictly worse deal that the buyer discovers after paying.

---

## 6. The editor surfaces

| Surface | Where | Notes |
|---|---|---|
| "Save as block" toolbar button | `packages/editor/.../plugins/General` | Registers `core:save-as-block`, which only **fires an event**. The dialog and the network calls belong to the app. |
| Save dialog | `apps/web/.../block-library/dialogs/save-block-dialog.tsx` | Two writes: create the row (slug), then PATCH the fragment (namespaced from the slug). |
| Library panel | `apps/web/.../block-library/sidebar/` | Its own sidebar tab, fed by `GET /blocks/library`, grouped by role. Locked rows are shown and badged, not hidden. |
| Drag bridge | `.../block-library/block-drag-provider.tsx` | JIT-registers a throwaway block under `__jit__`, exactly as `asset-provider.tsx` does. **Do not invent a second insertion path** — that file is the only one in the codebase that inserts without re-parsing. |
| Buy dialog | `.../block-library/dialogs/buy-block-dialog.tsx` | A `renderToCanvas` surface. Reuses `/billing`'s `TransferInstructions` and `PendingOrderNotice`, so a block purchase and a plan upgrade are visibly paid for the same way. |
| Block editor | `/blocks/editor/[slug]` | Designer-gated, one artboard, no page manager, no library plugin (a block does not nest a marketplace block) and no content fields. |

**Insertion timing.** The panel already knows from the feed whether a row is locked, so a
locked tile never starts a drag. An allowed tile prefetches on `pointerdown` (which always
precedes `dragstart`) and drags from the cache; if the fetch has not landed, the drag is
refused rather than stalled — clicking the tile always works and is the fallback. The
fragment is cached for the session, because dragging one block in three times is one
decision by the customer, not three royalty rows.

---

## 7. What is deliberately not built

- **Payouts.** `/studio/earnings` gained block and pack rows; it is still a report, not a
  wallet. Payouts are reconciled by hand.
- **Royalty pricing for `included` blocks.** Uses are counted, not valued — the same open
  question templates already have. Blocks make it more urgent, not different.
- **Payment gateway.** Every purchase ends at bank-transfer instructions plus an operator
  marking the order paid.
- **Content fields inside blocks.** See §2. Revisit only if repeatable content fields land.
- **Seller notifications.** Operators *are* now told in-app when a block order arrives, and the
  buyer when it is settled — but **the designer whose block sold is told nothing**, and there is
  still no mail transport, so nobody is reached who is not signed in. Someone must be watching
  `/admin/orders`. Pre-existing — this makes the queue busier.

---

## 8. Key files

**API** — `collections/Blocks/` (collection, `roles.ts`, `fragment-schema.ts`,
`content-access.ts`, `listing.ts`, `endpoints/`), `collections/BlockPacks/`,
`collections/BlockUsages/`, `utils/block-access.ts`, `utils/quota-hooks.ts#enforceBlockQuota`,
and the shared `marketplace/` module (`listing.ts`, `listing-fields.ts`, `projection.ts`,
`visibility.ts`, `kinds.ts`) that templates, blocks and packs all read.

**Editor** — `packages/editor/src/blocks/` (`types`, `validate`, `serialize`, `deserialize`),
`plugins/General/grapesjs-plugin.tsx`.

**Web** — `components/pages/editor/plugins/block-library/`, `app/(auth)/(panel)/blocks/`,
`app/(auth)/(panel-editor)/blocks/`, `app/(public)/marketplace/b|p/[slug]/`.

**Migrations** — `20260809_132924_blocks_marketplace`, `20260809_135935_block_packs`.
