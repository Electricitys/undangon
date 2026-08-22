# The editor layout model — free movement, resize, and two style panels

> **A plan, not an implementation.** Nothing here is built. This document records what was
> researched, what the codebase already provides, what is genuinely missing, and — the part that
> matters most — **what must still be measured before anyone writes code**. Every claim about this
> repository carries a file or ADR citation; every claim about Figma or Wix carries a source link.
> Where something is unknown, it says so.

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
| Snap guides + distance labels during a drag | **Built** (GrapesJS `core:component-drag`) | `plugins/FreePosition/grapesjs-plugin.ts` |
| Snap **lines** drawn | **Not built** — GrapesJS only draws them under an undocumented `debug` flag | see [§7](#7-the-research-agenda) |
| Rotate grip on the selection | **Built** | [ADR 0029](../decisions/0029-a-handle-on-the-selection-and-a-drag-that-waits.md) |
| Resize handles | **Built, on two types only** | `plugins/Columns/` — row (height), cell (width) |
| Resize preserves the authored unit | **Built** — on by default upstream | GrapesJS `Resizer` `defOpts.currentUnit: true` |
| Per-breakpoint style rules | **Built** — four viewports, mobile-first `min-width` | [ADR 0023](../decisions/0023-a-design-declares-how-wide-it-wants-to-be.md) |
| Flex container authoring ("Stack") | **Partly** — a plain grouping `<div>` plus the Flex sector, not a first-class stack | `plugins/Box/`; the **Flex** sector |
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
(`CommandResize`), because this determines whether "resize keeps the unit" is a subsystem or a flag:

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
  `vw` correctly uses `el.ownerDocument.defaultView`. The canvas is a phone-sized iframe, so a
  `vh` resize computes against the wrong height. Upstream bug; needs confirming against a live
  canvas before it is worked around.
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

The open part is narrower than it looks and is stated as a question in [§7](#7-the-research-agenda).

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
| Auto layout | the whole **Flex** sector — `flex-direction`, `flex-wrap`, `justify-content`, `align-items`, `align-content`, `order`, `flex-basis`, `flex-grow`, `flex-shrink`, `align-self` — plus `padding` ⚠️ **`gap` is missing entirely** |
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

## 7. The research agenda

Each is a question with a **method**. None is a task; none should be answered by assumption.

1. **Do the snap guides already work, and how well?**
   `plugins/FreePosition/grapesjs-plugin.ts` documents `core:component-drag` as *"free pixel dragging
   with snap guides"*. GrapesJS computes snap targets and distance labels but only draws the
   **lines** under an undocumented `debug` flag that leaks DOM into the global tools element.
   *Method:* drive the real canvas in the e2e harness and observe what is drawn and what is only
   computed. This decides the cost of every visual affordance downstream.

2. **Confirm the resizer findings against a live canvas.**
   §3 is read from GrapesJS source, not measured. *Method:* put a bare `resizable: true` on a
   scratch type, author a `%` width, resize, and read back `Css.getIdRule(id, {mediaText})`. Confirm
   (a) the unit survives, (b) the write lands on the **selected breakpoint's** rule and not the base
   one, (c) the `vh`-against-`window.innerHeight` bug reproduces inside the iframe, and (d) a
   `rem`-authored element really does become px.

3. **Can docking intent be recovered from the declarations alone — and if not, does an attribute
   survive a save?**
   Two halves. If `left`+`right` both set is unambiguously "stretch", one-sided is "dock to that
   edge", and `left:0;right:0;margin-inline:auto` is unambiguously "centred", the model needs **no
   new storage** at all and §4's attribute question disappears. *Method:* enumerate the five
   constraint states, write each by hand, and check each round-trips to exactly one state.
   If storage is needed, establish whether Payload's `jsonSchema` on the `data` field is **enforced
   on write** or is only an admin-editor hint. *Method:* POST a document with an unknown top-level
   key and read it back. Per-component attributes should be unaffected either way (§4), but that is
   worth confirming in the same test rather than inferring.

4. **Which types resize, and why each?**
   Needs a list with a reason per entry, not a blanket default. An image and a spacer plainly should;
   a text node bound to a content field probably should not, because its height is the customer's
   content and a frozen height clips it. *Method:* walk the type registry, and for each ask what a
   frozen `width`/`height` does to the longest plausible customer value.

5. **How does resize interact with the aspect-ratio frame?**
   *Free position* gives the parent an `aspect-ratio` so vertical percentages mean the same at every
   width (ADR 0027). Writing `width`/`height` into that frame is unexplored — including whether a
   `%` height inside it is measured against the ratio-derived height or collapses.

6. **What happens to documents already saved?**
   Free-positioned elements exist in the wild. Any change to what a drag writes needs either a
   migration or an explicit "documents saved before this keep the old behaviour" rule, stated in the
   ADR. Note the precedent: the `h-20` on old Columns cells was left in place rather than migrated.

7. **Should `gap` join the Flex sector, and where does `padding` show up in Figma mode?**
   `gap` is absent from the config today and is half of what Figma calls auto layout. `padding` is
   declared in **Dimension** but belongs to the auto-layout group visually — which is precisely the
   kind of re-grouping the arrangement layer exists to do, and a good first test of it.

8. **Does anything break when one `Property` is rendered in two places at once?**
   The arrangement layer may show one property under two groups (e.g. `padding`). *Method:* render
   the same `Property` twice and check the draft state in `StylePropertyField` and the bind button
   do not fight. If they do, the arrangement must be constrained to a partition.

---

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
