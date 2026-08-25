# The editor layout model — free movement, resize, and two style panels

> **A plan, not an implementation.** Nothing here is built. This document records what was
> researched, what the codebase already provides, what is genuinely missing, and — the part that
> matters most — **what must still be measured before anyone writes code**. Every claim about this
> repository carries a file or ADR citation; every claim about Figma or Wix carries a source link.
> Where something is unknown, it says so.
>
> **The build breakdown lives in [`editor-layout-model-build.md`](./editor-layout-model-build.md)** —
> every file to create or change, each module's exported contract, and the phasing. Read this one
> first for the decisions; go there for the components.

Prompted by a comparison with [viding.co](https://viding.co) and, behind it, the two editors
designers actually arrive expecting: **Figma** and **Wix Studio**. The ask, in three parts:

1. Everything **moves freely**, and **some types resize**.
2. A responsive layout model where a position or a size keeps **the unit it was authored in**, not a
   percentage forced on it.
3. **Two style-panel modes** — a Figma-like designer panel and today's advanced/developer CSS panel —
   so the *field layout* differs by mode while the design underneath is identical.

This supersedes and absorbs the *Positioning anchors* section of
[`../ROADMAP.md`](../ROADMAP.md), which stated the constraint problem but not the panel or the
resize half.

---

## 1. What already exists

The honest inventory, because most of the vocabulary is here already and the size of this change
depends entirely on which rows are empty.

| Capability | State | Where |
|---|---|---|
| Free drag of a positioned element | **Built** | [ADR 0027](../decisions/0027-free-drag-is-a-gesture-not-a-component-property.md); `plugins/FreePosition/` |
| A drag preserves the authored unit, per axis | **Built** | [ADR 0030](../decisions/0030-an-authored-unit-wins-over-the-seeded-percentage.md); `dragUnitFor` |
| Snap **to** guides during a drag, edges **and centres** | **Built** (GrapesJS `Dragger`, unconditional) | measured — [§7](#7-phase-0-results--the-agenda-answered) |
| Snap **lines** drawn | **Not built** — `debug`-only, and that renderer is unusable scaffolding | measured — the geometry is on `dmode:move` / `dmode:active` |
| Distance **labels** | **Not built** — needs `guidesInfo`, which this repo never sets | measured |
| Rotate grip on the selection | **Built** | [ADR 0029](../decisions/0029-a-handle-on-the-selection-and-a-drag-that-waits.md) |
| Resize handles | **Built, on two types only** | `plugins/Columns/` — row (height), cell (width) |
| Resize preserves the authored unit | **Built** — on by default upstream | GrapesJS `Resizer` `defOpts.currentUnit: true` |
| Per-breakpoint style rules | **Built** — four viewports, mobile-first `min-width` | [ADR 0023](../decisions/0023-a-design-declares-how-wide-it-wants-to-be.md) |
| Flex container authoring ("Stack") | **Partly** — a plain grouping `<div>` plus the Flex sector, not a first-class stack | `plugins/Box/`; the **Flex** sector |
| The Flex sector actually reaching the panel | **Fixed in Phase 0** — it never rendered at all before | [§7](#7-phase-0-results--the-agenda-answered) |
| `gap` | **Added in Phase 0** | `constants/default-undangon-style-manager-config.ts` |
| Any style value as free text, unit included | **Built** | [ADR 0031](../decisions/0031-a-style-value-is-free-text-and-the-unit-is-part-of-it.md) |
| Per-axis constraints / docking | **Not built** | [§4](#4-constraints-and-docking) |
| A second style-panel arrangement | **Not built** | [§5](#5-two-panel-modes-one-property-model-two-arrangements) |
| Multi-select drag, arrow-key nudge, align/distribute | **Not built** | `tlb-move` moves one target and a multiple selection is refused |

---

## 2. The research

### Figma

Figma separates two mechanisms, and the separation is the useful part.

*Auto layout* is flex: direction, gap, padding, alignment, wrap — with each child sized **Fixed**,
**Hug contents**, or **Fill container**
([guide](https://help.figma.com/hc/en-us/articles/360040451373-Guide-to-auto-layout),
[sizing](https://www.junoschool.org/article/figma-fill-container-vs-hug-contents-fixed-width/)).
*Constraints* handle children that are **not** in an auto layout: pin left/right/top/bottom, centre,
or scale, per axis. A child inside an auto layout can opt out with *absolute position* and then uses
constraints like any other.

That maps onto CSS almost without loss: Hug is `width: auto` / `fit-content`, Fill is `flex: 1` or
`align-self: stretch`, Fixed is an explicit length.

### Wix Studio

The closer analogue, because Wix Studio emits responsive CSS rather than a scene graph.

- **Docking** — anchor an element to top/bottom/left/right or **centre** of its parent and hold a
  fixed distance from that edge as the parent resizes. Wix auto-docks to the nearest edge; an
  undocked element is plain absolute X/Y
  ([docs](https://support.wix.com/en/article/studio-editor-working-with-docking-margins-and-padding)).
- **Stacks** — a flex group. The nearest shipped thing is `plugins/Box/`: a plain `<div>` to drop,
  plus a *wrap what is already selected* command. A designer then sets `display: flex` and the Flex
  sector by hand. So the container and the properties exist; the opinionated "this is a stack"
  affordance does not.
- **An advanced CSS grid** with `fr` tracks, percentages and min/max
  ([docs](https://support.wix.com/en/article/studio-editor-working-with-an-advanced-css-grid)).
- **Fluid units** — the default unit is **`px* (Scale)`**, described as *the pixel equivalent,
  relative to your current canvas size*. The designer **types pixels** and Wix stores something that
  scales. Text uses `vw` with a min and max font size.

That last one is the interesting idea and the one most easily got wrong: the value the designer
edits is not necessarily the unit that is stored.

---

## 3. The unit rule, extended from position to size

**The principle is already settled for position.**
[ADR 0030](../decisions/0030-an-authored-unit-wins-over-the-seeded-percentage.md) supersedes
ADR 0027's *"the drag writes offsets, in percentages, and nothing else"*: `dragUnitFor` reads the
mobile-first cascade and preserves whatever unit is there, **independently per axis**. So the second
of the three asks is, for position, already the shipped behaviour.

It was never extended to **size** for a simple reason: ADR 0027's drag writes no `width` or `height`
at all, so there was no size value to preserve a unit on.

**What GrapesJS's own resizer already does.** Read from `node_modules/grapesjs/dist/grapes.mjs`
(`CommandResize`) and since **confirmed on a live canvas** ([§7](#7-phase-0-results--the-agenda-answered)),
because this determines whether "resize keeps the unit" is a subsystem or a flag:

- On `onStart` it reads the current `width`/`height` **from the model style**
  (`em.Styles.getModelToStyle(component).getStyle()`), falling back to computed style when the rule
  has no parseable value, and derives `unitWidth` and `unitHeight` **separately**. This is ADR 0030's
  rule, per axis, already implemented upstream.
- Unit preservation is gated on `config.currentUnit`, which **defaults to `true`** in the
  `Resizer`'s `defOpts` and is merged over by a type's `resizable` object. So it is already on for
  both Columns types; `CELL_RESIZER`'s explicit `currentUnit: 1` is redundant rather than the thing
  that enables it. There is no flag to turn on.
- `convertPxToUnit` converts the pixel gesture back into the preserved unit and supports
  `px pt pc in cm mm % vw vh vmin vmax` and the `svw/lvw/dvw/svh/lvh/dvh` family. **`rem` and `em`
  are not supported** and fall through to a `default` branch that rewrites the unit to `px` — it
  does *not* mislabel the number, but a `rem`-authored element silently becomes px-authored after
  one resize. That is the one real gap in the upstream unit story.
- ⚠️ `vh`, `vmin` and `vmax` divide by bare **`window.innerHeight`** — the *editor* window — while
  `vw` correctly uses `el.ownerDocument.defaultView`. **Confirmed live:** at the Mobile viewport a
  100px resize became `13.889vh` (÷720, the editor window) instead of `11.848vh` (÷844, the frame).
  The error is not a fixed factor — it moves with the editor window size.
- The write goes through `modelToStyle.addStyle(...)`, i.e. the Style Manager's own target
  resolver — so it lands in the `#id` rule for the **currently selected device**, exactly like a
  panel edit, and `__emitCmpStyleUpdate` keeps the panel in sync.
- `keepAutoWidth` / `keepAutoHeight` preserve an `auto` value instead of freezing it. That is
  Figma's **Hug contents**, upstream, for free.
- When `em.getDragMode(component)` is truthy the resizer *also* writes `top`/`left` in **px**.
  ADR 0027 deliberately never persists `dmode` (the gate is per-gesture), so `getDragMode` is always
  falsy here and this branch never fires. Worth knowing before anyone "fixes" the drag mode to be
  persistent — it would start writing px positions behind the unit rule's back.

**So the conclusion for ask (1) and (2):** resize is not a new subsystem, and "keep the authored
unit" is not new behaviour. It is *already* the model — `resizable` is a per-type prop, two types use
it, the write goes through the Style Manager per breakpoint, and the unit is preserved per axis by
default. The work is choosing which types get handles and why, and deciding what to do about `rem`.

---

## 4. Constraints and docking

Per-axis constraints are the missing half of designer mode. Structure, unchanged from the ROADMAP
section this absorbs: a **closed five-way choice per axis**, compiled to plain CSS — `left`+`width`,
`right`+`width`, `left`+`right` (width auto), centred, or both as percentages. No layout engine, no
solver.

Three things about it are **already settled** and must not be re-litigated:

- **Centring cannot use `transform`.** Every animation preset's keyframes end at `transform: none`
  with `animation-fill-mode: both`, so an animated centred element would sit half its own width off
  centre permanently — and `transform` is itself a designer-facing field in the **Extra** sector, so
  the two would overwrite each other in the same `#id` rule. Use
  `left: 0; right: 0; margin-inline: auto`. This is the same trap that put rotation on the
  independent `rotate` property ([ADR 0015](../decisions/0015-animation-is-attributes-and-one-stylesheet.md),
  [ADR 0029](../decisions/0029-a-handle-on-the-selection-and-a-drag-that-waits.md)).
- **The vertical axis is the hard one.** A Figma frame has a fixed height; an invitation section's
  height comes from its content. The `aspect-ratio` that *Free position* writes on the parent is what
  makes a vertical percentage meaningful today (ADR 0027), and a `scale` constraint needs that height
  resolvable by construction rather than by luck.
- **Storage: compile to CSS at drag end, keep any intent attribute as the editor's memory only.**
  CSS cannot round-trip authorial intent (`left: 40%` does not say whether the designer meant "40%
  from the left" or "scale with the frame"), so an attribute is likely needed — but the published
  page must stay pure CSS and nothing on the **render path** should parse it. If it is ever read
  there, it needs the `decodeFrameOpts` "never throws, never returns a partial" discipline and its
  own ADR.

  One constraint worth stating precisely, because it is easy to overstate:
  `collections/Templates/field-data-schema.ts` declares `additionalProperties: false` — but only at
  the **top level** of the project JSON (`title`, `state`, `dataSources`, `pages`, `fontFamilies`,
  `styles`, `symbols`). `pages` is `items: { type: 'object' }` with nothing inside it constrained, so
  a **per-component attribute is not affected**. A new *top-level* key would be. That makes the
  attribute route the safe one — though whether Payload enforces this schema on write at all, as
  opposed to using it only for the admin JSON editor, is question 3 below.

The open part turned out to be **closed**: Phase 0 measured that all five states round-trip out of
the declarations, so no storage is needed at all — see
[§7](#7-phase-0-results--the-agenda-answered).

---

## 5. Two panel modes: one property model, two arrangements

### The recommendation

**A panel mode is a *view*. It is never a second writer.**

- `constants/default-undangon-style-manager-config.ts` stays the **single declaration of what
  properties exist** — their types, units, keywords, `canRef` flags.
- A new **pure** module (`StyleManager/arrangements.ts`) declares, per mode, a list of groups and the
  CSS property **names** in each. Names only — no types, no widgets, no writers. Pure and unit-
  testable in the existing vitest suite.
- `StyleManager/index.tsx` already receives live `Property` objects via `@grapesjs/react`'s
  `StylesResultProps`. It builds a `Map<name, Property>` from `sectors.flatMap(s =>
  s.getProperties())`, resolves the arrangement against that map, and renders each hit through the
  **existing** `StylePropertyField`.

Everything that field already carries is therefore inherited by both modes for free: the bind button
and its content-field/repeat-column channels ([ADR 0038](../decisions/0038-a-bound-style-is-an-attribute-the-render-path-hoists.md)),
`FieldDataBound`, breakpoint awareness and the set-here/set-elsewhere dot, and the own-vs-inherited
clear semantics. A property added once appears in both modes. A name in an arrangement that resolves
to nothing is simply skipped — so the arrangement cannot desync into a crash.

Mode selection persists with `useLocalStorage` (`hooks/use-local-storage.ts`), the same hook the
resizable left panel uses.

### Why not the alternatives

- ✗ **Swap GrapesJS sector configs at runtime.** Re-registering sectors rebuilds the `Property`
  models, discarding per-field state (value drafts, the bind hook's read), and every property would
  have to be declared twice.
- ✗ **A bespoke Figma panel with its own writers.** Two sources of truth for one declaration — the
  exact failure ADRs 0030 and 0031 exist to prevent, and one this codebase has already paid for
  once: the style bind button read the available fields differently from the trait picker and got a
  different, wrong answer.

### The mapping, which is why this is cheap

Every field a Figma-style panel would show is **already a declared property**:

| Figma group | Properties, all already declared |
|---|---|
| Position & size | `position`, `left`, `top`, `right`, `bottom`, `width`, `height`, `max-width`, `min-height`, `z-index`, `rotate` |
| Auto layout | the whole **Flex** sector — `flex-direction`, `flex-wrap`, `justify-content`, `align-items`, `align-content`, `gap`, `order`, `flex-basis`, `flex-grow`, `flex-shrink`, `align-self` — plus `padding` |
| Fill | `background-color` (`canRef`), `background` |
| Stroke | `border`, `border-radius` |
| Effects | `box-shadow`, `opacity` |
| Text | the whole **Typography** sector |

So Figma mode is a **re-grouping and re-labelling of existing properties**, plus `gap`, plus the two
canvas writers (resize handles → `width`/`height`; dock → the offsets). The genuinely new UI is
small: a 3×3 constraint pad, a Fixed/Hug/Fill segmented control that writes existing properties, and
an X/Y/W/H row.

### Advanced mode is today's panel, unchanged

It is already the developer surface. ADR 0031 made every value free text with the unit part of it, so
`calc()`, `clamp()`, `min()`/`max()` and custom properties already type through today. A raw
whole-declaration editor is a separate question and is **not** proposed here.

---

## 6. Free movement and resize on the canvas

The canvas half must write through the same path as the panel, so the X/Y/W/H fields and the handles
are two surfaces onto one value. GrapesJS's resizer already satisfies this
(`modelToStyle.addStyle`, see [§3](#3-the-unit-rule-extended-from-position-to-size)); a dock control
must be built to match.

"Some types resize" is already how the codebase is shaped: `resizable` is a per-type prop, `Columns`
opts in, `LoadingScreen` and `ScrollSnap` explicitly opt **out**. What is missing is a stated rule
for the rest — see question 4 below.

---

## 7. Phase 0 results — the agenda, answered

Measured on 2026-08-23. Questions 1–3, 7 and 8 are **closed**; 4–6 remain open and are still
questions with a method. Where a measurement contradicted an earlier claim in this document, the
claim has been corrected in place rather than left standing.

The live measurements ran on `/testing-editor?fixture=template` — the one editor route that needs no
session, no record and no database.

> **2026-08-25, [ADR 0047](../decisions/0047-the-container-decides-the-gesture.md):** the storage
> question below is now settled for one case. `data-srg-freeform` is the first stored intent
> attribute in the positioning system — a container *mode* is not derivable from CSS when the
> container is empty — and it is **editor-read-only**: the render path never parses it, so the
> `decodeFrameOpts` discipline is not needed until someone adds a reader, which requires its own ADR.

### 1. The snap guides — ✅ answered, and better than assumed

- **Snapping is unconditional.** `Dragger.snapGuides` runs whenever `guidesTarget.length`, with no
  flag, and `getElementGuides` computes six guide points per element: `t`, `b`, `l`, `r`, plus
  **`x` = horizontal centre and `y` = vertical centre**. So **centre snapping already works today**.
- **Guide lines** are drawn only under `opts.debug`, and `renderGuide` is debug scaffolding, not an
  affordance: hard-coded `green`/`red`, a nested label div, `width: 100%`, appended to
  `guidesContainer`. Unusable as shipped.
- **Distance labels** need `opts.guidesInfo`. ⚠️ **Re-measured 2026-08-24, and this bullet used to be
  wrong in the other direction.** It said the repo does not set it, so no labels show. The repo does
  not — but **core does**: `tlb-move` passes `guidesInfo: 1` itself (`grapes.mjs:51477`, 0.23.2), as
  does `Droppable.handleDragEnter`. So `dmode:active` already fires on every designer drag, and
  GrapesJS' own `.gjs-guide-info` labels — created unconditionally in `getGuidesContainer` and styled
  by the CDN stylesheet `provider.tsx` loads — **are rendering today**. Workstream D is therefore
  mostly *suppression* (`skipGuidesRender: true`) plus our own drawing, not enablement.
- **The clean path, which changes Workstream D's cost.** `dmode:move` fires every frame carrying
  `{ guidesTarget, guidesStatic, guidesMatched }`, unconditionally. And `renderGuideInfo` triggers
  **`dmode:active` per matched guide** with full geometry (`posFirst`, `posSecond`, `size`,
  `sizeRaw`) — with the `skipGuidesRender` check guarding only the *rendering*, not the trigger. So
  `{ guidesInfo: true, skipGuidesRender: true }` yields every number with **zero GrapesJS DOM**.
  Drawing proper guide lines is therefore a `renderToCanvas` overlay over an existing event payload —
  no patching, no `debug`, no DOM leak.

### 2. The resizer — ✅ answered, with numbers

Measured against a live canvas at the Mobile viewport (frame 390×844, editor window 1280×720).

- **`getModelToStyle` resolves the selected breakpoint's id rule.** It returned a `CssRule` with
  selector `#inow`; at Tablet its `mediaText` was `(min-width: 768px)`, at Mobile the base. An
  `addStyle` at Tablet wrote there and **did not leak to base**. §1's "one writer, three surfaces"
  invariant holds.
- **`convertPxToUnit(100px)`** →

  | unit | result | verdict |
  |---|---|---|
  | `px` | `100px` | ✓ |
  | `%` | `25.641%` | ✓ against the **frame** width (390) |
  | `vw` | `25.641vw` | ✓ against the frame width |
  | `vh` | `13.889vh` | ✗ **wrong** — divides by the editor window's 720, not the frame's 844; should be `11.848vh` |
  | `pt` | `75pt` | ✓ |
  | `rem`, `em`, `ch` | `100px` | ✗ unit rewritten to px |

  So the `vh`/`vmin`/`vmax` bug is **confirmed live**, and it varies with the editor window size
  rather than being a fixed factor. `rem`/`em` silently become px, confirming the one real gap in
  the upstream unit story.

### 3. Constraints — ✅ answered: **no storage needed**

A headless probe wrote each of the five constraint states into an `#id` rule and read it back:

- All five round-trip with **every declaration intact**.
- **`margin-inline` survives** — it is neither expanded to `margin-left`/`margin-right` nor dropped,
  and it **reaches the published CSS**. So the settled centring recipe is safe to emit.
- The five states are **mutually distinguishable by declaration shape alone**, keyed on
  `(unit of left, unit of right, unit of width, whether margin-inline is auto)` — five signatures,
  no collisions.

**Therefore `readConstraint` can recover intent from the declarations, and Workstream C needs no
attribute, no schema change, no render-path parsing and no storage ADR.** One caveat to carry into
the implementation: the reader is unambiguous for the states *this feature writes*, because
`constraintStyleFor` always writes the counterpart explicitly. Hand-authored CSS could still be
ambiguous, so the reader needs a defined fallback rather than a throw.

**On the storage question anyway:** Payload **does** enforce the `data` field's `jsonSchema` on
write — `fields/validations.js` runs `ajv.validate(schema, value)` and returns `ajv.errorsText()`.
⚠️ This corrects the earlier "silently strips" phrasing: an unknown **top-level** key is *rejected*
with a validation error. Per-component attributes are unaffected, because `pages` is
`items: { type: 'object' }` with nothing inside it constrained.

### 7. `gap`, and the Flex sector that never rendered — ✅ done, and it uncovered a live defect

`gap` is now declared in the Flex sector (in full, because `PropertyFactory` has no definition for
it). But measuring it surfaced something bigger.

**The Flex sector never rendered in the shipped panel.** With an `<h1>` selected on a freshly loaded
editor, the Style panel showed five sector headers — *General, Dimension, Typography, Decorations,
Extra* — and **Flex was not among them**. Ten declared properties, none reachable, on the sector a
designer needs most for layout.

The mechanism: `PropertyFactory` gives its flex properties `requires: { display: ['flex'] }`, and
`Property.isVisible` resolves that by scanning the sectors for the `display` property and comparing
**`model.get('value')`** — the value stored in the element's own `#id` rule. **Never computed
style.** In this codebase layout comes from Tailwind utility classes, so `display` holds `''` while
the element is laid out as a flex container perfectly well.

Fixed by declaring `requires: undefined` on the five gated properties (and `requiresParent: undefined`
on `flex-basis`), which is supported because `Sector` merges an `extend` object over the built-in
definition. **Verified in the browser:** the same page, the same click, now renders all six sectors
and all eleven Flex fields including `Gap`.

⚠️ **A testing lesson worth more than the fix.** This defect is **invisible to headless vitest**: a
headless editor reports all six sectors visible with *both* the old and the new config, because
`isVisible` skips the `requires` branch entirely when called without a `sectors` argument — which is
what happens with no panel view. A vitest guard here passes before and after the fix and is therefore
worthless. **The regression guard for sector visibility must be e2e.** (A first attempt at a vitest
guard was written, measured against the committed config, found to pass without the fix, and
deleted.)

### 4. Which types resize, and why each? — ⛔ still open

Needs a list with a reason per entry, not a blanket default. An image and a spacer plainly should; a
text node bound to a content field probably should not, because its height is the customer's content
and a frozen height clips the longest plausible value — which is exactly why `elementStyleFor`
writes `width` but never `height`. *Method:* walk the type registry and, for each, ask what a frozen
`width`/`height` does to the longest plausible customer value.

### 5. How does resize interact with the aspect-ratio frame? — ⛔ still open

*Free position* gives the parent an `aspect-ratio` so vertical percentages mean the same at every
width (ADR 0027). Writing `width`/`height` into that frame is unexplored — including whether a `%`
height inside it resolves against the ratio-derived height or collapses.

### 6. What happens to documents already saved? — ⛔ still open

Free-positioned elements exist in the wild. Any change to what a drag writes needs either a
migration or an explicit "documents saved before this keep the old behaviour" rule, stated in the
ADR. Precedent: the `h-20` on old Columns cells was left in place rather than migrated.

### 8. One `Property` rendered in two places at once — ⛔ still open

The arrangement layer may show one property under two groups (`padding` under both Auto layout and
Size). *Method:* render the same `Property` twice and check the draft state in `StylePropertyField`
and the bind button do not fight. If they do, arrangements must be constrained to a partition.


## 8. What this deliberately does not propose

- **A custom CSS grid editor.** Wix's grid is a large surface of its own and nothing in the current
  block vocabulary asks for it.
- **Custom or designer-editable breakpoints.** Four viewports, mobile-first, is settled by ADR 0023.
- **Anything that reopens the animation taxonomy.** It is *closed* on purpose
  ([ADR 0015](../decisions/0015-animation-is-attributes-and-one-stylesheet.md)) — that is what lets
  `buildAnimationCss` emit only what a page uses and makes the drift test meaningful.
- **A persistent `dmode`.** ADR 0027 rejected it with reasons that still hold, and §3 adds one more:
  it would switch on a px position write inside the resizer.
- **A raw stylesheet editor.** Advanced mode already accepts arbitrary values per property.

---

## 9. Sequencing, if it is ever approved

Roughly in dependency order, each step shippable and reversible on its own:

1. Answer questions 1–3. They are measurements, not code, and any of them can change the design.
2. Fix the one live gap found while writing this: `gap` is absent from the Flex sector.
3. The arrangement layer plus a mode toggle, with Figma mode built only from properties that already
   exist. Nothing new is authored; this is provably behaviour-preserving.
4. `resizable` extended to the agreed type list (question 4).
5. Constraints/docking, with its own ADR, once question 3 has settled where intent lives.
6. The remaining designer affordances the ROADMAP already lists as blocked on this: multi-select
   drag, arrow-key nudging, align/distribute, guide lines.
