# 0023 — A design declares how wide it wants to be, on the wrapper

- **Status:** Accepted
- **Date:** 2026-08-19
- **Supersedes:** nothing. Settles two things at once: the breakpoint convention every Style
  Manager edit is written into, and where a document-level layout choice is stored. Sits beside
  [ADR 0015](./0015-animation-is-attributes-and-one-stylesheet.md) (animation is attributes plus
  one stylesheet), whose storage argument this reuses, and is constrained by
  [ADR 0022](./0022-an-editor-affordance-loses-the-cascade.md) on the canvas half.

## Context

Two problems, discovered together.

**The viewport switcher had never been built.** `deviceManager` had been configured with three
viewports since the editor was written, `plugins/CanvasViewport` had been listening for
`device:select` the whole time, and `EditorProps.viewports` existed as an override hook that
nothing in the repository passed — but no UI ever called `setDevice`. The canvas was permanently
pinned to a 375px phone and there was no laptop viewport at all.

**Underneath it, every Style Manager edit was being written into a media query nobody has.**
GrapesJS writes each rule into `em.getCurrentMedia()`, which is
`(<mediaCondition>: <the selected device's widthMedia>)`. The stock `mediaCondition` is
`max-width` and the default device carried `widthMedia: 599px`, so every rule any designer had
ever written was:

```css
@media (max-width: 599px) { #component-id { … } }
```

Nothing about the round-trip was broken. `styles[]`, `blocks/serialize.ts`,
`blocks/deserialize.ts` and `getCss({ keepUnusedStyles: true })` all carried it faithfully — to a
page where it did not apply to anybody holding a screen 600px or wider. The design looked right on
the canvas, because the canvas iframe *is* 375px, and published half-styled.

Adding a laptop viewport on top of that would have shipped a switcher that writes broken CSS, so
the convention had to be settled first.

Separately, the product needs the shape most Indonesian invitation vendors ship: a mobile-only
design held, on a wider screen, in a centred phone-width column with a decorative backdrop filling
the rest of the window. That is a **document-level** choice, and it needed somewhere to live.

## Decision

### 1. Breakpoints are mobile-first, with the phone as the unconditional base

`mediaCondition: "min-width"`, and the phone viewport carries **no `widthMedia` at all**. A rule
written on the phone is therefore unconditional; tablet (`768px`) and laptop (`1024px`) are
overrides on top of it. This is what `spec/editor-spec.ts` already told the generator to do, and
what the Tailwind `md:` classes on the canvas have always done.

`CssGenerator.sortMediaObject` sorts ascending as soon as **every** query in the sheet is
`min-width`, so the cascade comes out in the right order for free — and one surviving `max-width`
rule flips the whole stylesheet to descending order. The two conventions cannot coexist, which is
why the legacy rules are rewritten rather than tolerated.

`render/normalize-legacy-media.ts` promotes `(max-width: 599px)` to base, idempotently, in three
places: on editor load (so the next save persists it), on the public render path (so a document
already published and never reopened is repaired too — this is what makes a database migration
unnecessary), and on block insert (a marketplace block was authored under the same default, and
`mediaText` participates in `ruleKey`, so an unrepaired fragment would merge as a second, dead
rule beside the repaired host one).

**Only that one query is touched.** The other configured viewports were unreachable without a
switcher, so a rule in one of their queries is something else entirely and guessing at it would be
the kind of silent rewrite the function exists to undo.

### 2. The layout mode is an attribute on the GrapesJS wrapper

`data-srg-layout="frame"`, plus `data-srg-frame` / `-color` / `-image` for its options.

The first half of the argument is ADR 0015's: the project's top level is closed.
`TemplateDataSchema`, `BlockFragmentSchema` and the zod save schemas in `apps/api` all reject or
**silently strip** unknown keys, returning 200 — so a new top-level project key would vanish on
save with no error.

The second half is specific to this feature and is the decisive one.
`endpoints/invitation-from-template.ts` starts an invitation by copying `template.data` and
nothing else — not `meta`, not any other column. A layout mode kept *beside* the project rather
than inside it would be lost the moment a customer used the template, which is the only moment
that matters. On the wrapper it copies for free.

It also lands in the right place at render with no wiring: `ComponentWrapper.toHTML` with
`asDocument: false` emits the wrapper as an ordinary element and `render/render-project-data.ts`
asks for `tag: "div"`, so the attributes arrive on the outer `<div>` of the published page — and
`layout/collect.ts` reads the whole configuration back out of the markup, the same way
`collectAnimationAssets`, `collectLoaderAssets` and `compileTailwindFor` do. Nothing scans the
database.

### 3. The frame is inert below 768px, and `contain: paint` is what makes it work above

The entire stylesheet sits inside `@media (min-width: 768px)`. A framed page on a phone is
byte-identical to a responsive one: no column, no backdrop, no nested scroll port. This is not an
optimisation. The rules turn the design into a nested scroller, and doing that on the device the
artefact is actually opened on would change `dvh` behaviour, URL-bar retraction and every snap
deck, in exchange for nothing a phone user could see.

Above the breakpoint the column declares `contain: paint`. The cover block and the loading screen
are both `position: fixed; inset: 0`; without a containing block, a framed page on a laptop is a
430px column of invitation with a cover spread across the entire screen behind it — precisely the
broken look the mode exists to prevent. One declaration makes the column the containing block for
fixed descendants *and* clips them to its rounded box.

It is also why the backdrop is a **sibling element** rather than a `::before`: a pseudo-element of
a `contain: paint` box is clipped to that box, so a backdrop drawn there would be invisible by
construction.

Snap decks need no changes. They size themselves with `h-dvh` / `min-h-dvh`, and the column is
exactly `100dvh` tall, so `100dvh` inside it still resolves to the height of the thing it is
inside.

## Consequences

**Good.**

- Style Manager edits reach the screens they were written for. Documents saved under the old
  default are repaired at render, so pages that render unstyled on a laptop today start rendering.
- A designer can author only a mobile design and still publish a defensible desktop page, without
  the platform guessing what the wide layout should be.
- Zero API surface change for the layout mode: no zod edit, no JSON-schema edit, no
  `editor-spec.ts` conflict, and it survives template → invitation copy by construction.
- A responsive document publishes byte-identical markup and CSS to how it published before the
  mode existed — `collectLayoutAssets` returns `null` and `writeLayout` removes every attribute
  that is not carrying information.

**Costs, stated.**

- **The canvas does not get the wrapper's attributes for free.** In the editor the wrapper renders
  into the frame `<body>` without reflecting its attributes, so `plugins/Layout` stamps
  `data-srg-layout` and the option custom properties by hand, and re-stamps on
  `canvas:frame:load` because a device switch rebuilds the frame. That is a second code path
  agreeing with the first by hand, and it is the thing most likely to drift.
- **Not every frame declaration can live in `@layer utilities`.** ADR 0022 says a canvas
  affordance should hand the cascade back to the designer, and `border-radius` and `box-shadow`
  do. `margin-inline: auto` cannot: the Tailwind browser build emits its preflight *unlayered*, so
  `body { margin: 0 }` outranks a layered rule however the layers are ordered, and the column
  rendered hard against the left edge of the canvas. Centring is structure here, not decoration.
  ADR 0022's instinct still holds; the judgement is where the line between the two sits.
- **A framed page has a nested scroll port on wide screens.** The document no longer scrolls, the
  column does. Anything that assumes the document scroller — a future scroll-progress indicator,
  an anchor-link helper — has two cases to handle now.
- **The breakpoint constant is duplicated in intent.** `FRAME_BREAKPOINT_PX` and the tablet
  viewport's `widthMedia` must stay the same number, or the frame appears at one width on the
  canvas and another in the browser. They are separate values because one is a device and the
  other is a stylesheet; the coupling is stated in both files and nowhere enforced.
