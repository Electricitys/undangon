# Editor layout model — the build breakdown

> **A plan, not an implementation.** Nothing here is built. This is the component-by-component
> companion to [`editor-layout-model.md`](./editor-layout-model.md), which holds the *what* and
> *why* — the Figma/Wix research, the inventory of what already ships, and the eight questions that
> must be **measured** before anyone writes code. This document holds the *how*: every file to
> create or change, each module's exported contract, what it reuses, and the order to do it in.
>
> Read the research doc first. Where a workstream here depends on an unanswered question, it names
> the question and says what changes if the answer is no.

**The product goal.** A designer should be able to open a template and rework it **in minutes** —
move and resize anything, with a panel arranged for design work — while a developer keeps today's
raw CSS surface. Two panel arrangements over one property model; one writer behind every surface.

---

## §1 The invariant, and how to read this

**One writer, three surfaces.** A Style panel field, a canvas drag, and a canvas resize or dock
handle all end at the same place: `component.addStyle(...)` → the `#id` CSS rule for the **currently
selected breakpoint**. Any new piece that writes anywhere else is wrong by construction.

That is not aspiration, it is measured. GrapesJS's own resizer writes through
`em.Styles.getModelToStyle(component).addStyle(...)`. `getModelToStyle` resolves
`cssC.getIdRule(id, { state })` with **no `mediaText`**, and `CssComposer.getIdRule` defaults an
absent `mediaText` to `em.getCurrentMedia()`. Because `selectorManager: { componentFirst: true }` is
set (`constants/default-options.ts`), its `useClasses` branch is dead and it always takes the
`avoidInlineStyle` path. So the resizer lands on the same `#id` rule, at the same breakpoint, as a
panel edit — [ADR 0023](../decisions/0023-a-design-declares-how-wide-it-wants-to-be.md)'s
mobile-first cascade included. This is what makes the design coherent instead of three systems
fighting over one declaration.

Four workstreams, deliberately separable:

| | Workstream | Delivers | Gated on |
|---|---|---|---|
| **A** | [Two panel modes](#2-workstream-a--the-two-panel-modes) | The "edit in minutes" win | nothing — properties already exist |
| **B** | [Resize](#3-workstream-b--resize) | "some types resize" | measurement 2 |
| **C** | [Constraints & docking](#4-workstream-c--constraints-and-docking) | Wix-style docking | measurement 3 |
| **D** | [Canvas feel](#5-workstream-d--canvas-feel) | Snap lines, nudge, multi-select | measurement 1 |

Every file below is marked **NEW** or **MODIFY**. Paths are relative to
`packages/editor/src/` unless stated.

---

## §2 Workstream A — the two panel modes

> ✅ **Built.** See [§2b](#2b-what-phase-1-actually-shipped-and-the-two-surprises) for what shipped
> and the two things the plan did not anticipate.

The cheapest workstream and the one that most directly buys "minutes", because a designer-facing
panel needs **almost no new properties** — see the mapping table in the research doc's §5. This is a
re-grouping of `Property` objects that already exist, rendered through the field component that
already exists.

### A1 · `components/Editor/components/StyleManager/arrangements.ts` — **NEW**, pure

The single declaration of *how each mode groups properties*. Names only — no types, no widgets, no
writers. Pure, so it unit-tests in the existing node-environment vitest suite.

```ts
export type PanelMode = "designer" | "advanced";

export type ArrangementGroup = {
  id: string;
  label: string;
  /** CSS property names, in display order. */
  properties: readonly string[];
  /** A bespoke control rendered above the fields. */
  control?: "constraint-pad" | "size-mode";
  defaultOpen?: boolean;
  /** Per-property width classes, keyed by property name. Merged by A5. */
  widths?: Readonly<Record<string, string>>;
};

export const DESIGNER_GROUPS: readonly ArrangementGroup[];

/** Flattens every sector's properties into a name → Property lookup. */
export const propertyIndex = (sectors: Sector[]): Map<string, Property>;

/** Resolves names to live Property objects. Skips misses and empty groups. */
export const resolveGroups = (
  groups: readonly ArrangementGroup[],
  index: Map<string, Property>,
): { group: ArrangementGroup; properties: Property[] }[];
```

`propertyIndex` is `sectors.flatMap((s) => s.getProperties())` keyed on `getName()`. The panel
already receives `sectors: Sector[]` — that is the *entire* prop surface of
`StylesResultProps` from `@grapesjs/react` once `Container` is omitted — so no new plumbing is needed
to reach the properties.

`resolveGroups` **skips a name that does not resolve, and skips a group that ends up empty.** That is
the safety property: an edit to the sector config can never crash the panel, only quietly shrink it.

The nine designer groups, every property already declared in
`constants/default-undangon-style-manager-config.ts` except `gap` (A6):

| Group | Properties | Control |
|---|---|---|
| Position | `position`, `left`, `top`, `right`, `bottom`, `z-index`, `rotate` | `constraint-pad` |
| Size | `width`, `height`, `max-width`, `min-height` | `size-mode` |
| Auto layout | `display`, `flex-direction`, `gap` ⚠️, `justify-content`, `align-items`, `flex-wrap`, `padding` | — |
| Child | `flex-grow`, `flex-shrink`, `flex-basis`, `align-self`, `order` | — |
| Text | the Typography sector, unchanged | — |
| Fill | `background-color`, `background` | — |
| Stroke | `border`, `border-radius` | — |
| Effects | `box-shadow`, `opacity` | — |
| Extra | `transition`, `transform`, `object-fit`, `float` | — |

Note `padding` appears under Auto layout while being declared in the **Dimension** sector — that
re-grouping is precisely what this layer exists to do, and it is research question 7's first test.

### A2 · `StyleManager/panel-mode.ts` — **NEW**, pure

```ts
export const PANEL_MODE_KEY = "undangon:editor:style-panel-mode";
export const PANEL_MODE_DEFAULT: PanelMode = "designer";
/** Total. Anything that is not a known mode returns the default. */
export const coercePanelMode = (value: unknown): PanelMode;
```

Modelled on `components/Editor/components/Layout/panel-width.ts`'s `clampPanelWidth`, which already
learned the lesson its test pins: a naive coercion sends `null`, `""` and `[]` to `0`, so they must
be rejected explicitly rather than clamped. Same failure shape, same guard.

Persisted with `useLocalStorage` (`hooks/use-local-storage.ts`) — the hook the resizable left panel
already uses, which dispatches a custom event so two hook instances stay in sync.

### A3 · `StyleManager/mode-switcher.tsx` — **NEW**

The segmented control, at the top of the panel. Follows the house pattern, which the codebase names
explicitly at `plugins/ContentFields/content.tsx:195-197`:

> "Segmented control, matching the two existing uses in the editor
> (`StyleManager/fields/field-radio.tsx`, `SelectorManager`): a `Tabs` with a full-width `TabsList`
> and no `TabsContent`, driven by external state."

⚠️ **Naming.** "Designer mode" is **already taken** — it is the label of `FREE_POSITION_COMMAND` in
the top bar (`TopBar/action-bar.tsx`) and of `PluginFreePosition` itself. The two panel modes need
different words. *Design* / *CSS* reads clearly and collides with nothing.

### A4 · `StyleManager/index.tsx` — **MODIFY**

```
BreakpointStylesProvider
├─ <ModeSwitcher />
└─ mode === "advanced"  → today's Accordion over `sectors`, byte-for-byte
   mode === "designer"  → Accordion over resolveGroups(DESIGNER_GROUPS, propertyIndex(sectors))
```

Keeping the advanced branch **literally unchanged** is what makes this provably regression-free: the
existing path is still the existing path, and the new path is additive.

`BreakpointStylesProvider` must keep wrapping **both**. Its whole reason for existing is that
`readBreakpoints` makes three `Css.getIdRule` calls once per panel instead of ~200 across 40+ fields.

`sectorMark` needs **no change** — it takes `Property[]`, so a *group* inherits the
set-here / set-elsewhere dot for free.

### A5 · `StyleManager/style-property-field.tsx` — **MODIFY** (one line)

Today:

```tsx
export default function StylePropertyField({ prop, ...rest }: StylePropertyFieldProps) {
  …
  <div {...rest} className={cn("mb-3 px-2", prop.isFull() ? "w-full" : "w-1/2")}>
```

`className` is **not** destructured, so it arrives inside `rest` — and the explicit `className`
attribute sits *after* the spread, which means a caller-supplied class is **silently discarded**.
Every field is therefore locked to half- or full-width, decided solely by `prop.isFull()`. Designer
mode needs a 2-up X/Y row and a 4-up padding row, so this must become:

```tsx
export default function StylePropertyField({ prop, className, ...rest }: StylePropertyFieldProps) {
  …
  <div {...rest} className={cn("mb-3 px-2", prop.isFull() ? "w-full" : "w-1/2", className)}>
```

`cn` is tailwind-merge, so a passed `w-1/4` displaces the computed width instead of fighting it.

**This is the only change to the field, and it is additive.** Everything else is inherited untouched
by both modes: the bind button and its two channels
([ADR 0038](../decisions/0038-a-bound-style-is-an-attribute-the-render-path-hoists.md)), the
`FieldDataBound` tier that wins over the type switch, `BreakpointIndicator`, the own-vs-inherited
clear semantics, and the `canRef` fallback that lights up composite colour children. Not
re-implementing any of that is the entire argument for this approach.

### A6 · `constants/default-undangon-style-manager-config.ts` — ✅ **DONE in Phase 0**

Two changes landed, and the second was not on the original plan.

**`gap` is declared**, in full rather than extended, because `PropertyFactory` has no definition for
it — the same reason `z-index` and `rotate` are spelled out in General. A bare `"gap"` string would
land as `type: ''` and render as an untyped text box.

**Every gated Flex property now declares `requires: undefined`** (and `flex-basis` also
`requiresParent: undefined`). This was a live defect, not a nicety: **the Flex sector never rendered
in the shipped panel at all.** `PropertyFactory` gives its flex properties
`requires: { display: ['flex'] }`, and `Property.isVisible` resolves that against the `display`
*Property's* stored value — the element's own `#id` rule, never computed style. Layout here comes
from Tailwind classes, so that condition could essentially never pass. Ten declared properties,
none reachable.

Verified in the browser: same page, same click, five sector headers before → all six after, with all
eleven Flex fields including `Gap`. See the research doc's
[§7](./editor-layout-model.md#7-phase-0-results--the-agenda-answered).

⚠️ **The regression guard must be e2e, not vitest.** A headless editor reports all six sectors
visible with *both* configs, because `isVisible` skips the `requires` branch when called without a
`sectors` argument — which is what happens with no panel view. A vitest guard passes before and
after the fix, so it proves nothing. See §8.

⚠️ Only the `sectors` key of this file reaches `grapesjs.init`: `default-options.ts` spreads
`DEFAULT_UNDANGON_STYLE_MANAGER_CONFIG["sectors"]` into a **different** object and re-declares
`custom` and `showComputed`. The other flat keys in the source file are not passed through. Adding a
top-level key here does nothing.

### A7 · The right panel is 280px and not resizable — **MODIFY**

`Layout/index.tsx` hard-codes it at the call site:

```tsx
<BlockDetailsSidebar className={"gjs-column-r max-w-70 w-full border-l"} />
```

Grouped designer rows do not fit in 280px. The machinery to fix it **already exists** for the left
panel and should be generalised rather than rewritten:

- `Layout/panel-width.ts` — `clampPanelWidth`, the min/max/default/step constants, the storage key.
  Generalise to take a key (or become a small factory), keeping the existing constants as the left
  panel's instance.
- `Layout/sidebar-resizer.tsx` — already `role="separator"` with pointer capture and
  arrow/Home/End keys. Add a `side: "left" | "right"` prop; `Canvas/canvas-resizer.tsx` already
  carries a `side` in its `useRef({ x, width, side })` start snapshot as the precedent.
- `SideBar/content.tsx` — the inline-width-beats-`w-0` trick and the `data-resizing` attribute that
  suspends the transition are both reusable as-is.

⚠️ `SideBar/block-details.tsx` carries a load-bearing ScrollArea hack — Radix's inner viewport
wrapper is `display: table`, forced back to `block`. Anything in this panel that will not shrink
becomes horizontally unreachable, so **every designer group row needs `min-w-0`** on its flex
children. This is the same fault that made the Layers row wrap.

---

> ⚠️ **A5's one-liner and A4's accordion were both superseded on 2026-08-24.** Design mode now
> renders **flat, always-open sections** and drops the text label above any field whose control
> already carries a glyph — see
> [ADR 0044](../decisions/0044-a-control-that-names-itself-needs-no-label.md). The `widths` map and
> the `cn` merge below are unchanged and still how a field claims a full row; what changed is the
> chrome around them. CSS mode is exactly as described here.

## §2b What Phase 1 actually shipped, and the two surprises

Built as designed: `arrangements.ts` and `panel-mode.ts` (pure, 16 unit tests),
`mode-switcher.tsx`, the `StyleManager/index.tsx` branch, the A5 one-liner, `gap`, and the resizable
inspector. Nine design groups — Position, Size, Auto layout, In its parent, Text, Fill, Stroke,
Effects, More — every one built from properties that already existed. The modes are named **Design**
and **CSS**, because "Designer mode" was already taken by free positioning.

Two things were **not** in the plan, and both were found by measuring rather than by reasoning.

### A persisted panel width was silently ignored — a hydration hole in `useLocalStorage`

The inspector remembered its width in `localStorage` and then rendered at the default anyway. The
cause is a genuine trap in the shared hook, not in this feature:

`useLocalStorage`'s `useState` initializer reads storage. Under SSR the *server* render cannot, so it
returns the default and emits HTML at 280px. During hydration the client initializer **does** read
storage and returns 420 — so the hook's own mount effect then calls `setStoredValue(420)` with a
value *identical* to the one already in state. React bails out of that re-render, and the DOM keeps
the server's 280px forever. State said 420; the panel sat at 280.

`{ initializeWithValue: false }` is the fix and is what the option exists for: both server and client
start at the default, so the mount effect is a real state change and React patches the style. The
cost is one frame at the default width — which is why this panel deliberately has **no width
transition**, so the correction lands as a snap rather than a visible slide.

⚠️ The left panel escapes this **by accident**: it applies its width only while a plugin is selected,
and selecting one is itself a state change. Anything else that persists geometry and renders it
unconditionally will hit this, so it is recorded in `RISKS.md {#persisted-geometry-hydration}`.

### `defaultValue` on a Radix accordion is captured before the panel has any properties

Position and Size are meant to open by default. They opened collapsed, because `defaultValue` was
derived from the *resolved* groups — and on the accordion's first mount `StylesProvider` has not
supplied its sectors yet, so that list is empty and Radix captures `[]`. It reads `defaultValue`
once and never again. Deriving it from the **static** `DESIGN_GROUPS` instead is correct and cannot
race: ids with no matching item are simply held in state until one appears.

### One honest note on how this was verified

Manual browser measurement of the width was **actively misleading** for about a dozen readings. With
the browser pane not compositing, CSS transitions freeze mid-flight, so every `getComputedStyle`
width returned a paused animation frame rather than a settled value — which reads exactly like a
constrained element, and sent me looking for an `!important` rule that did not exist. Playwright waits
for stability; that is why every geometry claim here is asserted there. Both new width tests were
confirmed to fail with their fix reverted.

## §3 Workstream B — resize

"Some types resize" is already the shape of the codebase: `resizable` is a per-type prop, `Columns`
opts in for its row (height) and cell (width), and `LoadingScreen` and `ScrollSnap` explicitly opt
**out** with a stated reason. What is missing is a policy for everything else — and a home for the
config, which today is three module-private consts inside `plugins/Columns/grapesjs-plugin.ts`.

### B1 · `plugins/Resize/resize-policy.ts` — **NEW**, pure

```ts
export type ResizeAxes = "both" | "width" | "height" | "none";

/** All eight named handles off; callers turn on what they need. */
export const RESIZER_BASE: Readonly<Record<string, number>>;

export const resizerFor = (
  axes: ResizeAxes,
  extra?: Record<string, unknown>,
): Record<string, unknown> | false;

/** Component type → axes, one row per type, each with a reason in a comment. */
export const RESIZE_POLICY: Readonly<Record<string, ResizeAxes>>;

export const resizableFor = (typeName: string): Record<string, unknown> | false;
```

`RESIZE_POLICY` is how **research question 4** gets answered — a list with a reason per row, not a
blanket default. The shape of the reasoning: an image and a spacer plainly resize; a text node bound
to a content field probably should not, because its height is the customer's content and a frozen
height clips the longest plausible value. That reasoning is exactly why `elementStyleFor` in
`FreePosition/free-position.ts` deliberately writes `width` but **never** `height`.

`Columns` then consumes this module, so its `RESIZER_BASE` / `ROW_RESIZER` / `CELL_RESIZER` stop
being a second, private declaration of the same idea. Note while doing so: `CELL_RESIZER`'s explicit
`currentUnit: 1` is **redundant** — `Resizer`'s `defOpts.currentUnit` is already `true`.

Two things come free from upstream and should be turned on deliberately:

- `keepAutoWidth` / `keepAutoHeight` preserve an `auto` value instead of freezing it. That **is**
  Figma's *Hug contents*, already implemented.
- Unit preservation per axis is the default (see §1 and the research doc's §3). Nothing to build.

The one real gap is **`rem`**: `convertPxToUnit` has no case for it and its `default` branch rewrites
the unit to `px`, so a `rem`-authored element silently becomes px-authored after one resize. GrapesJS
passes an `updateStyle(customStyle)` callback in its `component:resize` event props for exactly this
kind of override — that is the intended fix, gated on measurement 2 confirming the behaviour on a
live canvas.

### B2 · `plugins/Resize/grapesjs-plugin.ts` + `index.ts` — **NEW**

Descriptor with `environments: ["editor"]`.

> ✅ **Built**, and the mechanism is **not** the one planned here. See
> [ADR 0040](../decisions/0040-a-resize-is-answered-on-an-event-never-stored-on-the-component.md).

**The plan said "derive at runtime via a `component:create` listener, never write to the model". That
is self-contradicting, and measuring it showed why:** a `component:create` listener *is* a model
write. `resizable` is absent from `toJSON`'s delete list and `getChangedProps` drops a prop only when
it `===` the type's default, so a per-instance `set()` **serialises into `projectData`** — verified
by reading `getProjectData()` back. It would then be copied into every invitation
([ADR 0002](../decisions/0002-copy-on-use-server-side.md)) and carried into the marketplace by
`serializeBlock`. Exactly the failure
[ADR 0027](../decisions/0027-free-drag-is-a-gesture-not-a-component-property.md) rejected
`setDragMode` over.

**The actual seam is an event.** `CommandSelectComponent.initResize` triggers
`component:resize:init` with a **mutable** options object and reads `opts.resizable` back out of it
afterwards. So the answer is given per selection, per mode, and no model is touched — which also
means nothing to migrate and nothing to strip from a thumbnail or a published page. It is the same
shape as `FreePosition`'s `command:run:before:tlb-move` hook.

⚠️ Also corrected: `addType("default")` does **not** "reach nothing". It replaces the registry's
model (`compType.model = methods.model`), so plain `<div>`s created afterwards do get the new
defaults; what it cannot reach is types whose class was derived from the captured base at module load
(`text`, `image`). And `addType("text")` reaches the built-in text type by name perfectly well. All
four claims measured.

---

## §4 Workstream C — constraints and docking

The genuinely new vocabulary, and the one place this feature could grow a storage format. The goal is
that it does not have to.

### C1 · `plugins/Constraints/constraints.ts` — **NEW**, pure

```ts
export type Axis = "x" | "y";
export type ConstraintMode = "start" | "end" | "stretch" | "centre" | "scale";

/** Reads authorial intent back out of the declarations. */
export const readConstraint = (
  axis: Axis,
  specified: Record<string, unknown>[],
): ConstraintMode;

/** Emits a complete axis, counterpart always explicit. */
export const constraintStyleFor = (args: {
  axis: Axis;
  mode: ConstraintMode;
  start: number;
  end: number;
  size: number;
  frameSize: number;
  unit: DragUnit;
}): Record<string, string>;
```

**`specified` is not a new reader.** `FreePosition/grapesjs-plugin.ts`'s `specifiedStyles` already
builds `Record<string, unknown>[]` — one entry per breakpoint media, base first, read via
`Css.getIdRule(id, { mediaText })` — and **three** existing helpers already consume exactly that
shape: `dragUnitFor`, `hasCompetingAnchor`, and the anchor-class checks. `readConstraint` is a fourth
consumer of an array that already exists. Better still, `dragUnitFor`'s key union is already
`"left" | "top" | "right" | "bottom"`, so **per-axis unit preservation for docking needs no new code
at all** — it is [ADR 0030](../decisions/0030-an-authored-unit-wins-over-the-seeded-percentage.md)
applied to keys it already accepts.

`readConstraint` is what answers **research question 3**. If the five states round-trip out of the
declarations, then nothing new is stored: no attribute, no schema change, nothing for the render path
to parse, and no ADR for a new vocabulary. If they do not round-trip, the fallback is an editor-only
attribute — and *then* it needs its own ADR, plus the `decodeFrameOpts` "never throws, never returns
a partial" discipline if anything on the render path ever reads it.

`constraintStyleFor` must **always write the counterpart explicitly** (`right: auto` when docking
left, and so on), so switching mode cannot leave a stale `right` behind quietly changing the box's
width. That is the same failure `dropStyleFor`'s `clearAnchorX` / `clearAnchorY` already exist to
prevent, and the reason `hasCompetingAnchor` documents its asymmetry: a false negative costs a nudge,
a false positive silently changes width.

Two constraints on the emitted CSS, both already settled:

- **Centring is `left: 0; right: 0; margin-inline: auto`, never `transform`.** Every animation
  preset's keyframes end at `transform: none` with `animation-fill-mode: both`, so a
  `translateX(-50%)` centring is erased the moment any entrance finishes — permanently, not just
  during the entrance — and `transform` is itself a designer-facing field in the Extra sector, so the
  two would overwrite each other in one `#id` rule. Settled by
  [ADR 0015](../decisions/0015-animation-is-attributes-and-one-stylesheet.md); it is the same trap
  that put rotation on the independent `rotate` property
  ([ADR 0029](../decisions/0029-a-handle-on-the-selection-and-a-drag-that-waits.md)).
- **The vertical axis needs a resolvable height.** `margin-block: auto` and a `scale` constraint both
  do. The `aspect-ratio` that `frameStyleFor` writes on the parent is what supplies it today
  (ADR 0027) — which is why research question 5 asks how resize interacts with that frame.

### C2 · `plugins/Constraints/constraint-pad.tsx` — **NEW**

The 3×3 pad, rendered through A1's `control: "constraint-pad"` slot in the Position group.

- Reads the current per-axis mode with `readConstraint`, so the pad reflects the document rather than
  keeping its own state.
- Writes `component.addStyle(constraintStyleFor(...))` inside a `um.stop()` / `um.start()` window, so
  one interaction is one undo entry — the pattern `FREE_POSITION_ELEMENT_COMMAND` uses when it
  touches both the parent frame and the child.
- Gates on `canFreeDragNow` / `isFreePositioned` from `FreePosition/free-position-gate.ts` rather
  than keeping a second answer to the same question. ⚠️ That module's own warning applies: **ask the
  gate, never read `DRAG_ATTR`** — the attribute is written from a `queueMicrotask` flush and a raw
  DOM write is not a React signal.

### C3 · `plugins/FreePosition/grapesjs-plugin.ts` — **MODIFY**

Route the drag's `options.addStyle` through `constraintStyleFor` when a constraint is set, instead of
`dropStyleFor`. One writer for the panel and the canvas; a drag on a right-docked element keeps it
right-docked instead of silently converting it to a left offset.

---

## §4b What Phase 3 shipped, and the three corrections

`src/constraints/constraints.ts` (pure, 44 tests including every mode round-tripped in **both**
units), `StyleManager/controls/constraint-pad.tsx`, and the Position group claiming the arrangement
layer's reserved `control` slot. Five states per axis, two axes, appearing as soon as an element is
positioned. Five e2e assertions on a real canvas.

Three things the plan had wrong:

- **No GrapesJS plugin.** C3 specified `grapesjs-plugin.ts` and `index.ts`; both would have been
  empty. The logic is pure and the control is rendered by the panel, so `src/constraints/` is a
  domain module beside `layout/` and `animation/`, and the pad lives with the panel it belongs to.
- **`UndoManager.stop()` around a single write is wrong.** It *suppresses* the entry rather than
  coalescing it, so the change becomes un-undoable. That pattern exists in
  `FREE_POSITION_ELEMENT_COMMAND` only because it writes to two components and needs the pair to
  collapse into one entry. A single `addStyle` is already one entry.
- **The pad gates on the document, not on designer mode.** The plan said `canFreeDragNow`. But this
  writes the same four offsets the `left`/`top`/`right`/`bottom` fields beside it already write, and
  those are not gated — gating it would hide the control exactly when a designer opened the panel to
  use it. It gates on the element being positioned instead, read from computed style because
  `position` almost always arrives from a class here.

⚠️ **And one bug the unit tests could not have caught.** `stretch` and `scale` are the same shape and
the unit is the only thing separating them. Centring writes `left: 0`, which `parseLength` reports as
unitless, so `dragUnitFor` answered `%` — and the next stretch came out proportional, reading back as
a scale. The unit tests had pinned `px`. Fixed semantically rather than patched: the units *are* the
meaning of those two modes, so stretch always writes px and scale always `%`. The round-trip test now
covers both units, which is what would have caught it.

**C3 landed too, and the plan had its shape wrong in three places.** The drag now keeps the
constraint ([ADR 0042](../decisions/0042-a-drag-moves-a-constraints-numbers-and-never-its-mode.md)).

- **A drag writes edges only** — never the size, never the margin. `constraintStyleFor` states
  `width` for a start or end pin on `x` and clears the axis margin unconditionally, both right when a
  designer *picks* a mode and both destructive from a gesture: the width would freeze into an
  unlayered `#id` rule that outranks every Tailwind utility permanently, and the margin clear would
  delete an author's own on every drag. `dragConstraintStyleFor` delegates and then selects keys
  **in**, so a property that function grows later cannot leak onto a drag.
- **The far edge is a delta, not a derivation.** The plan said capture `size` once and compute
  `end = frameSize - start - size`. That inherits `RISKS.md {#percentage-basis-mismatch}` and
  `{#rotated-element-measurement}` — and because a drag *writes* it, the first would surface as a jump
  on mouseup rather than a quiet drift. `origin.end - (start - origin.start)` over two computed
  insets reads no size at all.
- **The mid-drag/final split the plan assumed is not available.** Writing only `left` mid-drag on an
  element whose rule still says `right: 40px` leaves it over-constrained with `width: auto`, so the
  browser honours both edges and visibly *stretches* the box under the cursor for the whole gesture.
  Mid-drag and final therefore emit the same declarations.

**And a centred axis is immovable**, decided rather than overlooked: `margin-inline: auto` carries no
offset to move, demoting to a pin destroys intent silently, and encoding the offset as asymmetric
insets reads back as a stretch. `RISKS.md {#centred-axis-immovable}` records that it reads as broken
until Workstream D can label it.

⚠️ **One new e2e test claimed too much and was retargeted.** "Does not resize while it is being
dragged" was written against `#e2e-docked` and passed against the *unfixed* plugin — that element
carries an explicit `width: 120px`, so there is nothing to stretch. It now asserts on `#e2e-scaled`,
which is `width: auto` with both edges pinned, and was confirmed to fail with the fix reverted. Five
of the six new assertions do; the sixth covers `avoidStore` undo coalescing, which this change did not
break, and says so.

## §5 Workstream D — canvas feel

Measurement 1 is done, and it made this workstream **substantially cheaper** than the plan assumed.

**Snapping already works, edges and centres both** — `Dragger.snapGuides` is unconditional and
`getElementGuides` emits six points per element including the two centre axes. So the behaviour the
comparison was asking for is shipped; what is missing is only the *drawing*.

**And the geometry is already on an event.** `dmode:move` fires every frame with
`{ guidesTarget, guidesStatic, guidesMatched }`, and `dmode:active` fires per matched guide with
`posFirst`, `posSecond`, `size`, `sizeRaw`. The `skipGuidesRender` flag guards only GrapesJS's own
rendering, not the trigger — so `{ guidesInfo: true, skipGuidesRender: true }` hands us every number
with **zero GrapesJS DOM**.

⚠️ **Corrected while planning C3: `guidesInfo` is already on.** Core's `tlb-move` passes
`guidesInfo: 1` itself (`grapes.mjs:51477`, 0.23.2), and `Droppable.handleDragEnter` does too. So
`dmode:active` fires on every designer drag today **and GrapesJS' own distance labels are already
rendering** — the `.gjs-guide-info` elements it creates unconditionally in `getGuidesContainer`,
styled by the CDN stylesheet the provider loads. The work is therefore mostly *suppressing* them, not
enabling anything: pass `skipGuidesRender: true` alongside the existing `options.dragger` mutation in
`FreePosition`'s hook B, which is the same mutated-options object and keeps the block-drop path
untouched. Snapping is as described — `Dragger`'s constructor defaults `snapGuides {x:5,y:5}` and
`snapOffset: 5`, so the `?? 0` fallback inside `isPointIn` is unreachable.

So guide lines and distance labels become **one `renderToCanvas` overlay subscribing to two events**,
following §6's contract. No `debug` flag, no patching, no DOM leak. Do not use GrapesJS's
`renderGuide` — it is debug scaffolding (hard-coded `green`/`red`, `width: 100%`).

> ✅ **The drawing is built** — `plugins/SnapGuides`, and
> [ADR 0043](../decisions/0043-snap-guides-are-drawn-from-an-event-not-from-grapesjs-dom.md).
> One thing the plan did not anticipate, and it is the load-bearing detail:
> **GrapesJS reports a match on alternating frames.** Measured over one snapped drag,
> `guidesMatched.length` per frame came out `[0,0,0,0,0,0,1,0,1,0,1,0,0,0,1,0]` — `snapGuides`
> acquires the lock, the next frame's `isPointIn` finds the pointer has moved on and releases it,
> and the frame after re-acquires. Drawn literally that strobes, which is part of why GrapesJS' own
> labels read as debug output. So a miss starts a 200ms timer rather than clearing.

Still blocked, with the blocker each:
- **Multi-select drag.** `tlb-move` moves `targets[targets.length - 1]` and ignores the rest, which
  is why `freeDragVerdict` returns `no("multi-select")` outright today.
- **Arrow-key nudging.** Needs the keymap gate
  ([ADR 0035](../decisions/0035-panel-elements-opt-out-of-the-keymap-gate.md)) and the same unit
  preservation as a drag.
- **Align / distribute.** Blocked on multi-select.

---

## §6 The overlay and gesture contract

Every new handle must obey this, and none of it is guessable. Extracted from `SelectionHandle` and
`CanvasMenu`, which paid for it.

- **Portal into `Canvas.getToolsEl()` and position with CSS.** `CommandSelectComponent.updateToolsGlobal`
  already sets that element's box from the selection and re-runs on selection, frame scroll, zoom and
  container resize. That is why the rotate grip does **zero** coordinate maths — `left: 50%;
  top: 100%` is centred under the selection by construction, and screen-px offsets stay
  constant-size at every zoom. GrapesJS's own resizer rides in the same element.
- **Initial state must be a reader, not `null`.** `Layout` rebuilds `renderToCanvas` from a `useMemo`
  keyed on the editor context value, which changes on **every selection** — so a canvas overlay is
  unmounted and remounted by the very act it responds to. `useState(() => editor.getSelected())`, not
  `useState(null)`.
- **A gesture must bind to `window` and outlive the component**, for the same reason: `tlb-move`'s end
  handler calls `setSelected`, which remounts every overlay mid-drag. When a gesture needs state to
  survive that, the idiom is the `WeakMap` store in `CanvasMenu/request.ts`.
- **Undo:** mid-gesture writes carry `{ avoidStore: true }`; the terminal write is stored. One
  gesture, one entry.
- **Subscribe to `component:styleUpdate`, never `component:update:style`.** Under `avoidInlineStyle`
  a style edit never touches the component's `style` prop, so the latter looks right and does
  nothing.
- **Coordinates:** `frameToScreen` / `screenToFrame` recover the zoom by dividing the measured frame
  width by its layout width. The pan needs no handling — GrapesJS applies zoom and pan as one
  transform, which `getBoundingClientRect()` has already folded in. Scroll needs none either, since
  in-frame `clientX/Y` are viewport-relative.

---

## §7 The cross-cutting checklist

Each item with the failure it prevents. The first three are the ones most likely to be missed.

1. **`environments` defaults to `["editor"]`, and an omission is silent.** `pluginsForEnv` filters on
   `(p.environments ?? ["editor"]).includes(env)`, so a plugin without it never runs on a published
   page. Worse, a **component type** outside the render-time set does not crash — it "silently
   degrades to a bare div: the node is still in the tree, GrapesJS cannot find its definition, and
   the styling, the traits and the script all vanish." New types need `["editor", "preview",
   "production"]` **and** a row in `spec/component-types.ts`'s `RUNTIME_BLOCK_TYPES`.
2. **A new `canvasCss` sheet needs three things**, not one: concatenation into `default-options.ts`'s
   `canvasCss`, a test asserting it is present there **and absent from `HEADLESS_RENDER_OPTIONS`**
   (six existing suites do exactly this pair), and — the one that gets forgotten — registration of
   every new affordance attribute in `components/Editor/strip-affordances.ts`. Both thumbnail paths
   screenshot the live canvas DOM, so an unregistered marker lands in saved images; the file's own
   comment says why nothing else will catch it: "`empty-state.test.ts` and friends assert on
   `getHtml()` and `getProjectData()`, which is exactly the surface this class of leak does *not*
   touch."
3. **Canvas sheets are paint-only.** No `position`, `display`, `width`, `height`, `min-height`,
   `transform` or `margin` — only `outline`, `cursor` and pseudo-elements
   ([ADR 0022](../decisions/0022-an-editor-affordance-loses-the-cascade.md)). That is what lets them
   stay unlayered so a stray `outline-none` utility cannot switch the affordance off, and it is why
   they cannot cost fidelity.
4. **Never add `select` to `canvas.customSpots`.** Two first-party sheets are keyed on `.gjs-selected`
   *inside the frame*; `default-options.test.ts` asserts the key is absent.
5. **A block's `components` must be definition objects, never an HTML string** — `DOMParser` does not
   exist in Node, so an HTML-string block renders in the editor and 500s the published page.
6. **Nothing on the render path may import from `plugins/index.ts`** — that barrel pulls in client
   React panels and fails the RSC build. Deep-path instead.
7. **One-shot commands need `noStop: true`** — `callRun` writes `Commands.active[id]` after `run`
   returns and `isActive` is a `hasOwnProperty` check.
8. **Presence-gate a top-bar button on `Commands.has(...)`**, not on a role prop: plugins are
   registered per resource in `apps/web/components/pages/editor/editor-config.tsx`, and an inert
   button is worse than no button.
9. **Icon-only buttons need an unconditional `aria-label`** — `ActionBarButton` sets it for exactly
   this reason, and `getByRole("button", { name: … })` is how the e2e specs find them.
10. **`z-index` values stay below 40** — `overlay/layers.ts` owns the 40/50/60 band for the lightbox,
    the cover and the splash.

---

## §8 Testing

- **vitest, node environment, co-located `*.test.ts`** for every pure module: `arrangements`,
  `panel-mode`, `resize-policy`, `constraints`. The suite stays in `node` deliberately — the absent
  `DOMParser` is what makes an HTML-string `components` fail loudly. Run with
  `pnpm --filter @repo/editor test`.
- ⚠️ **Property and sector *visibility* cannot be tested headlessly.** `Property.isVisible` skips its
  `requires` branch when called without a `sectors` argument, which is what happens with no panel
  view — so a headless editor reports every sector visible regardless of configuration. Phase 0 hit
  this directly: a vitest guard for the Flex-sector fix passed against the *unfixed* config and was
  deleted as worthless. Anything about what the panel actually *shows* belongs in e2e.
- **jsdom opt-in** for the pad and the mode switcher: `// @vitest-environment jsdom` plus
  `import "../../../test/dom"` for the `ResizeObserver` / `DOMRect` / pointer-capture shims.
- **A `renderProjectData` test** asserting constraints emit plain CSS and that no affordance marker
  reaches a guest — the `expect(html).not.toContain(...)` convention from
  `render/bound-styles-render.test.ts`, with `plugins: []` when the claim is "this needs no plugin".
- **e2e**, extending `apps/web/tests/e2e/free-position.e2e.spec.ts`. Reuse its `rulesFor(page, id)`,
  which walks `document.styleSheets` inside the frame — the only way to tell an authored `%` from the
  px it computes to, because computed style resolves both. A new `style-panel-modes.e2e.spec.ts`
  follows `layers-panel.e2e.spec.ts`'s discipline of polling for a **settled** geometry, since a
  panel animating open from `w-0` yields meaningless intermediate reads.
- ⚠️ **e2e fixture trap, the second one.** `projectWithBoxedHeading` is shared by four specs, and
  `layers-hotkeys` asserts the layer tree has exactly four rows and indexes into it by position.
  Adding elements to it unconditionally fails all seven of that spec's tests. New shapes go in behind
  an opt-in flag, applied to the one seed that needs them — not to the shared builder.
- ⚠️ **e2e fixture trap.** Seeded rules must be written `selectors: [{ name, type: 2 }]`, **not**
  `selectorsAdd: "#id"` — `Css.getIdRule` resolves through the SelectorManager, and a
  `selectorsAdd`-shaped rule is invisible to it. Already documented in `global-setup.ts`.

---

## §9 Phasing

Five phases, each shippable and reversible on its own.

| Phase | Work | Why here | Risk it removes |
|---|---|---|---|
| **0** | ✅ **Done.** Measurements 1–3 answered; `gap` declared; the Flex sector made reachable | Measurements, not code | All three answers landed: Workstream C needs **no storage**, Workstream D got cheaper, and a live panel defect was found and fixed |
| **1** | ✅ **Done.** Arrangements, the Design/CSS switcher, the resizable inspector, the A5 one-liner | Delivered the "minutes" win from properties that already existed | Found and fixed a hydration hole that made *any* persisted panel width silently ignored |
| **2** | ✅ **Done.** The policy, the `resize:init` listener, designer-mode gating, `Columns` left owning its own answer, and both inherited unit bugs corrected | Small, and unit preservation is already upstream | Answered "which types resize" with a reason per row — and found that per-instance application through the model was *impossible*, not merely untidy |
| **3** | ✅ **Done.** The pure module, the pad, the panel wiring, and the drag integration — [ADR 0041](../decisions/0041-a-constraint-is-recovered-from-its-own-declarations.md) and [ADR 0042](../decisions/0042-a-drag-moves-a-constraints-numbers-and-never-its-mode.md) | The genuinely new vocabulary | Storage decided by evidence: **none needed**. A stretch/scale unit collision caught in a browser that the unit tests had missed — and the second writer that had been quietly undoing the first is gone |
| **4** | 🟡 **Partly done.** Snap guide rules and distance labels ([ADR 0043](../decisions/0043-snap-guides-are-drawn-from-an-event-not-from-grapesjs-dom.md)). **Not** nudging; multi-select and align/distribute stay blocked on `tlb-move` | Snapping already worked — only the drawing was missing, and the geometry was already on an event | Found that GrapesJS' own distance labels had been rendering on every drag all along, and that a match is reported on alternating frames |

Phase 1 is worth doing even if 2–4 never happen: it is the largest usability gain per unit of risk in
the whole plan, and it does not change a single declaration the editor writes.
