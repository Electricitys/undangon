# 0044 — A control that names itself needs no label, and a Design group never collapses

- **Status:** Accepted
- **Date:** 2026-08-24
- **Changes:** the Design arrangement shipped in Phase 1
  ([`features/editor-layout-model-build.md`](../features/editor-layout-model-build.md) §2).

## Context

Design mode grouped the right properties but spent roughly twice the vertical space Figma's
properties panel does saying the same thing. Measured on one heading, before anything changed:
the **Position** group was 373px and **Size** was 213px, and one field cost ~80px — a 24px label
row, an 8px gap, a 36px control and a 12px margin.

Two specific things were wrong, and neither was "the spacing is too loose":

- **Every field said its name twice.** `property-glyphs.ts` already draws a glyph in the leading
  addon of every value field — `L`, `T`, `W`, `H` — and a text label sat above it reading "Left",
  "Top", "Width", "Height". Half the panel's height was the second copy.
- **The rows did not agree on a height.** 36px for a value field, 32px for a select, 36px for a
  colour, **16px** for a slider and a 54px floor for a stack. A column cannot read as a rhythm
  while its rows differ by 20px, and no amount of margin tuning fixes it.

## Decision

### 1. A field whose control carries a glyph loses its text label

Only in the **compact** density, which only Design mode asks for. CSS mode is untouched — that
surface was deliberately kept unchanged in Phase 1, and a developer reading raw CSS property names
wants them spelled out.

**Which fields those are is not a new judgement.** It is exactly "does this render through
`FieldValue`", because that is the only field that draws a glyph. Asking that question twice — once
to route the render and once to decide the label — is how a field ends up with a glyph *and* a
label, or with neither. So the routing moved into a pure `fieldKindFor` in `field-kind.ts` and both
callers read it.

Everything else — select, radio, colour, composite, stack, slider, file — keeps a caption, because
a swatch or a segmented control has nothing on it to say which property it edits.

⚠️ **The glyph is not the accessible name.** It stays `role="presentation"`; "L" is not a name. The
input gets `aria-label={prop.getLabel()}`. Nothing in this panel had an accessible name before this
change — no `<label>`, no `htmlFor`, no `aria-label` anywhere — so this is where that is fixed
rather than where it is lost.

### 2. One row height, and two of the old five were bugs

`FIELD_H` is `h-8`, applied at every control root. Two of the heights it replaces were defects
rather than choices, and both had been invisible because the intent was written down and simply
never took effect:

- `InputColor` spread `className` onto `ColorPicker`, whose root is a `flex size-full flex-col`
  wrapper — so `field-color`'s `h-8` sized the wrapper and the visible field stayed at the input
  group's `h-9`. `className` now styles the input group, which is what a caller passing a height
  means; no other caller passed one.
- `field-composite` passed `size={"sm" as any}` to a bare `<input>`, where it became an HTML `size`
  attribute with a non-numeric value and did nothing.

Also: the value field's height belonged on the `InputGroup`, whose root is hard-coded `h-9` — which
is why its `h-8` on the *input* never showed — and `FieldRadio`'s `Tabs` root carried
`flex flex-col gap-2` with a single child, adding 8px to every segmented row.

### 3. A Design group is a section, not an accordion

Always open, no chevron, no Radix, a hairline between sections.

Collapsing was costing more than it bought. A designer opens this panel dozens of times a day and
the state they want is almost always "show me the fields", so every session began by expanding the
same groups again. An always-open group needs no animation, no remembered state and no first-mount
`defaultValue` — which is what the accordion got wrong badly enough to need its own regression
test: Radix reads `defaultValue` once, and on that first render `StylesProvider` has no sectors
yet, so every group opened collapsed.

CSS mode keeps its accordion. Its sectors are a reference list, browsed rather than worked in.

### 4. The section header carries the set-here signal

Three type colours rather than a dot: solid when something in the group is set on this breakpoint,
dimmed when set on another, muted when set nowhere. That is the read that makes Figma's *Stroke*
and *Effects* recede while *Position* and *Fill* stay present — the panel says where the work is
before a word of it is read. A dot survives for `elsewhere` only, because that is the surprising
state and a colour step alone cannot separate it from plain emphasis.

The per-field version of the same signal moved onto the glyph, which brightens from
`text-muted-foreground` to `text-foreground`. It replaces `font-semibold italic` on the label text,
which had nowhere left to live.

### 5. Almost no motion, deliberately

Flattening **removes** the accordion animation from Design mode, which is the right answer for
something toggled that often. What is left is two 150ms colour transitions — the glyph and the
section header brightening as a value lands — and 150ms `ease-out` press feedback on the constraint
pad's icon triggers, which are the only icon-only controls here that change the document.

A hover reveal for the trailing affordances was planned and **not built**: `BreakpointIndicator`
returns `null` unless the value also exists on another breakpoint, and `canRef` is false for every
numeric property, so it would have been machinery for something that is almost never rendered.

## Consequences

- **Position 373px → 205px, Size 213px → 125px**, on the same element.
- **The panel is taller overall** — ~2470px with all nine groups open, against 888px with seven
  collapsed, and 26 inputs mount instead of 10. That is inherent to always-open, and the honest
  trade of the choice. Figma stays short by showing only sections relevant to the selection, which
  this does not do; if the scroll becomes a problem, **contextual groups are the fix, not
  re-adding collapse**.
- **`defaultOpen` is gone** from `ArrangementGroup`, and the e2e guard for the `defaultValue`
  first-mount bug with it — that failure cannot occur without an accordion. It is replaced by the
  property it was really protecting: every group's fields are reachable with no interaction.
- **Design groups carry `data-style-group="<id>"`** and their headers `data-style-header`. The e2e
  helpers in `apps/web/tests/e2e/style-panel.ts` are keyed on the id, not the visible label, because
  the label is what changes when someone renames a group.
- ⚠️ **A setup that waited on a Design-only element passed alone and failed in the suite.** The
  chosen mode lives in `localStorage`, so a run can arrive in either arrangement; a wait on a
  section header never resolves in CSS mode. Waits belong on the mode switcher, which both
  arrangements render. Recorded as the fifth trap on `style-panel.ts`.
- ⚠️ **Reaching into the panel by DOM order broke a third spec.** With every group open,
  `dresscode`'s `.first()` bind button began finding Text's `color` instead of Fill's
  `background-color` — and the failure surfaced as unpainted swatches, pointing nowhere near the
  cause. The rule is now written on `style-panel.ts` as its own numbered trap.
