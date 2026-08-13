# Digital gift — *Kado Digital*

> Bank and e-wallet account numbers with copy-to-clipboard, plus a QRIS image, as
> an editor block. Also the reason this shipped without the repeater the brief
> said it needed — which is the part most likely to be re-litigated by whoever
> reads this next.

## The blocker that turned out not to apply

The roadmap once parked this feature behind **repeatable content fields** — a claim
also repeated in `content-fields.md` and `rsvp-guests.md`. The reasoning was sound
and the conclusion was wrong, so it is worth stating exactly where it turns.

Content-field binding was scalar: one field name resolves to one value, with no
primitive saying "render this subtree once per record". That was true, and it was
what blocked photo galleries.

But a gift section does not need N of a **record**. It needs N of a **component** —
and GrapesJS has always been able to hold N of a component. So each account is its
own component type with its own entry in the Blocks panel, and a designer adds a
third rekening by dragging one in. Nothing is iterated, so nothing needs an
iterator.

This is the same manoeuvre the wishes wall made, from the other side: wishes has
genuinely dynamic N, so it clones a designer-styled template item in the browser.
Gift has **authored** N, so it does not have to clone anything.

| | Where the N comes from | How it is rendered |
|---|---|---|
| **Galleries** | Customer data, unknown at design time | A [repeatable field](./content-fields.md#repeatable-fields) over `data-collection` |
| **Wishes** | Strangers, at read time | Client-side clones of a template item |
| **Gift** | The designer, at design time | N real components on the canvas |

The repeater has since shipped, so galleries are no longer blocked — but the
argument above is unchanged and still the right triage. Gift did not need it then
and does not need it now: adding a rekening is a design decision, not data the
customer supplies. Ask which kind of N a "repeatable" request is before reaching
for the repeater.

## The shape

```
srg-comp-gift-1                      "Kado Digital"      ← the section
└─ Container
   ├─ Heading      h3 + p
   ├─ Accounts     [data-gift="accounts"]
   │  ├─ srg-comp-gift-account-1     "Bank BCA"          ← also its own block
   │  └─ srg-comp-gift-account-1     "GoPay"
   └─ QRIS         [data-gift="qris"]
      ├─ img[data-gift="qris-image"]   type: "image"
      └─ span
```

| Concern | Where it lives | Why there |
|---|---|---|
| Account values | Inline text nodes on the canvas | Separately styleable, editable by double-click, and — being `type: "text"` — they pick up the existing `content` binding trait for free |
| The QRIS image | A `type: "image"` node | `plugins/DataSources/grapesjs-plugin.ts` re-adds `image` with a `src` trait flagged `canRef`, so the asset picker *and* the bind button arrive with no work here |
| Everything, at rest | The project JSON in `invitations.data` | Saved by the editor's existing write path |

**Nothing was added to the API.** No collection, no endpoint, no migration, no
panel tab. `blocks.role: 'gift'` was already in the enum, so a designer can sell a
styled gift section through the block marketplace as-is.

### Why the values are text nodes and not traits

A trait would have meant the number is a string in a sidebar field, which cannot
be styled apart from the bank name beside it, cannot be edited where it is read,
and cannot be bound. Every other label in the RSVP and wishes blocks is a text
node for the same reasons. The only trait on an account card is `copyValue`, and
it exists for one case: a designer who formats a number for reading. Blank means
"copy what is displayed, with whitespace stripped", so `1234 5678 90` reads well
and copies as digits.

### E-wallets are not a second type

A GoPay account is the same card with the bank name rewritten and a phone number
in the number slot. Adding a `kind` trait would have bought a distinction the
markup does not make and the guest does not see.

## The traps

1. **`components` as an HTML string.** GrapesJS parses those through `DOMParser`,
   which does not exist in Node, so a string block renders on the canvas and 500s
   the published page — *and only once somebody actually places it*, because
   nothing parses a type that is never instantiated. Definitions only.
2. **`[data-env]` is absent on the editor canvas.** It is stamped only by
   `renderPublicProject`. Absent ⇒ `"editor"`; defaulting to `"production"` is a
   bug that has already shipped twice here.
3. **An image with no source still exports a `src`.** GrapesJS writes its own
   inline `data:image/svg+xml` placeholder — the grey mountain icon — so testing
   the attribute for emptiness never fires and a published page shows a grey box
   where the QRIS should be. The block treats a `data:` source as "nobody chose
   one" and hides the whole QRIS section, because an uploaded QRIS is always an
   asset-library URL. The hide is `env`-gated: on the canvas the section stays
   visible or it could never be styled.
4. **The copy notice must not be re-hidden on every script run.** The section's
   `previewState` paints the copied state on the canvas, and there is no defined
   ordering between a component's script and its children's — a defensive
   `notice.hidden = true` in the card script races it. The notice ships `hidden`
   in its definition instead, so nothing has to re-assert it.
5. **A re-entrancy guard skips the *whole* script, including new prop values.**
   GrapesJS re-runs a script on every re-render, so the guard is required — but it
   means a later `copyValue` edit never reaches a handler that closed over the
   first `props`. The current value is parked on the element and read at click
   time.

## Clipboard

`navigator.clipboard.writeText` is unavailable outside a secure context and can be
refused inside the editor's `about:blank` iframe, so the hidden-`textarea` +
`document.execCommand("copy")` path is the fallback rather than the legacy. The
five copy implementations in the panel (`publish-card`, `join-link-card`,
`transfer-instructions`, `guest-table`, `message-composer`) are React and cannot be
reused: a serialized GrapesJS script has no closure over module scope.

A failure is swallowed. The number is on screen and can be read, so a blocked
clipboard costs the guest a tap, not the feature — and an error toast on a wedding
page buys nothing.

## What this did *not* change about the security story

The block moves no money and calls no endpoint. Undangon does not receive, hold or
process a gift transfer; it renders account numbers the customer typed into their
own invitation, on a page they published. So `/privacy` gained two sentences —
gift details are content the customer creates and deliberately publishes, and the
"we take no payments" claim stays true — and nothing was added to
`docs/compliance/iso-27001-27701-roadmap.md`, because no new control was promised.

Worth stating plainly for whoever adds a payment gateway later: **the moment the
platform intermediates the money, that paragraph is wrong** and PCI/PJP scope
arrives with it.

## Where things are

- **Block:** `apps/web/components/pages/editor/plugins/gift-block.tsx` — both
  component types, both `BlockManager` entries, both scripts
- **Registration:** `apps/web/components/pages/editor/runtime-plugins.ts` — one
  entry; `editor-config.tsx` spreads that list into all four plugin sets and
  `render-public-project.tsx` imports the same one
- **Role in the marketplace taxonomy:** `apps/api/src/collections/Blocks/roles.ts`
  (`'gift'`, already present), labelled in `apps/web/components/constants.ts`
- **Tests:** `apps/web/tests/e2e/gift.e2e.spec.ts`, fixture in
  `apps/web/tests/e2e/global-setup.ts` (`projectWithGift`)

## Tests

```
pnpm --filter web test:e2e -- gift.e2e.spec.ts
```

The first assertion is that the published page returns **200**, for the same
reason `cover-block.e2e.spec.ts` opens that way — it is the only thing that
catches trap 1.

## Not built, deliberately

- **A payment gateway.** The platform does not stand between guest and couple.
  That is a business decision (`docs/business/monetization.md`), not a gap.
- **A "confirm you sent a gift" log.** It would need a collection, a public write
  path and the anti-abuse work that comes with one, to produce a number nobody
  can reconcile against an actual bank statement.
- **Bank logos.** A curated logo set is licensing work and a maintenance tail; a
  designer who wants one drops an image into the card, which already works.
- **A reveal toggle.** The common Indonesian pattern is a collapsed section behind
  a "Kirim Hadiah" button. It is a wrapper around this block rather than part of
  it, and can be added without touching either component type.
