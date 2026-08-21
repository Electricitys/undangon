# 0031 — A style value is free text, and the unit is part of it

- **Status:** Accepted
- **Date:** 2026-08-21
- **Supersedes:** nothing. Constrains every field in the Style Manager, and makes each property's
  `units` / `fixedValues` a **product** decision rather than whatever GrapesJS happened to ship.

## Context

The numeric field was a bare number plus a unit dropdown. Three problems, in increasing order of
how much they cost:

**The unit jumped out of the box as you typed it.** `getValue({ noDefault: true })` returns the
number without the unit, so typing `20px` put `20` in the input and `px` in the dropdown. Nothing
was wrong, and it read as if something had been eaten.

**Anything GrapesJS had no definition for got a plain text box instead** — `z-index` and `rotate`,
which are exactly what a designer reaches for after free positioning. Two controls for one job.

**Clearing a value did not stick.** `handleChange("")` called `prop.setValue("")`, which is
`@private`, skips `_up`, and never reaches `__getClearProps()`. On a composite the children survived
and `__getFullValue` *derived the old shorthand back from them*. On a plain property the declaration
really was removed — and then `StyleManager.__upProp` refilled the property from `parentStyles`,
which under `mediaCondition: "min-width"` includes the base rule, so clearing at Laptop put the
phone's value back. A `useEffect` keyed on the value read during render then copied it into the
input. Two different mechanisms, one symptom: *it goes back to the last saved value*.

## Decision

**One control: a dim draggable glyph, then the value as free text. The unit is part of the value.
Each property declares which values it can hold.**

### 1. Free text, because a CSS value is not a number

`10px`, `50%`, `auto`, `calc(100% - 2rem)`. Figma affords a bare numeric input because Figma has no
units and no keywords; a CSS editor does not have that luxury. So the value is one text box, and
the `number` branch and the plain-text fallback collapse into the same component — the only
remaining question is whether the *current* value parses as a number, which is what decides whether
the glyph is grabbable.

### 2. Units and keywords are declared per property, and that is now ours to get right

This is the load-bearing consequence. `PropertyNumber.parseValue` → `InputNumber.validateInputValue`
keeps a value **only** if it is a number carrying a unit from that property's `units`, or a keyword
from its `fixedValues`. Anything else becomes `''` — and `''` **deletes the declaration**.

So a keyword the list omits is not merely unsupported: typing it throws the value away silently.
GrapesJS' defaults are thin (`['initial','inherit','auto']` for lengths, and `unset`/`revert`
**nowhere at all**), which meant `none` vanished on every numeric field and `auto` vanished on
`font-size`.

`Sector` merges an object carrying `extend` *over* the built-in definition, so widening them in
`constants/default-undangon-style-manager-config.ts` is the supported fix and the one we take.
Adding a keyword to a property is now a deliberate act with a comment, not an accident of the
library's defaults.

### 3. Three write paths, because one cannot serve all three

- **A number or a listed keyword** → `prop.upValue`, keeping the model, the unit and the breakpoint
  machinery consistent.
- **An emptied box** → `prop.clear()`, never `setValue("")`. It is also the only call that resets a
  stack's layers and a composite's children.
- **Anything else** — `calc()`, `var()`, an unknown unit, an unlisted keyword — is written as a
  **raw declaration**, bypassing the parser that would destroy it.

The raw path is the one place the Property model and the rule can disagree. It is deliberately
narrow, injected into the field rather than reached for, and mirrors what
`breakpoint/breakpoint-indicator.tsx` already does for *copy here*.

### 4. Own, inherited, default — three states, not one value

The field's text holds only what is set **at the breakpoint being edited**
(`hasValue({ noParent: true })`). An inherited value (`hasValueParent()`) is the *placeholder*,
dimmed; the default is the placeholder when there is no inherited value either. That is what makes
an empty box mean "not set here" rather than "not set", and it is what makes clearing visibly stick.
`StyleManager/index.tsx` already drew its sector dots from exactly this pair — now the input agrees
with the dot and with the breakpoint indicator beside it.

There is **no value state and no sync effect** any more. A `Property` is a live Backbone model and
the panel re-renders on every `style:custom`, so the value is derived at render. The only local
state is the *draft* being typed, which is precisely what a sync must never overwrite — the pattern
`AnimationManager/animation-fields.tsx` already used.

### 5. The gestures

Drag the glyph to scrub (`ew-resize`, pointer capture). ↑/↓ step, Shift ×10, Alt ÷10. Wheel steps
**only while focused**, because on hover it would hijack the panel's own scrolling. Enter and blur
commit; Escape reverts. `100/2` and `48+8` are evaluated on commit by a hand-written
recursive-descent parser — never `eval`, because the text reaches a stylesheet and can arrive from a
template, a marketplace block or a generator. `+8` adjusts rather than replaces.

**The step comes from the unit**, not from `prop.getStep()`: 1 for `px`/`%`, 0.1 for `rem`/`em`,
0.01 for a 0–1 range like `opacity`. A step of 1 on `opacity` covers the whole range in one press.

**Scrubbing a keyword is refused.** Turning `auto` into `312px` because an arrow key was near Tab is
not an edit anyone asked for.

## Consequences

- **A commit identical to the last partial writes no undo entry.** `upValue` ends in a Backbone
  `set`, and an unchanged value fires no `change`, so `__upTargets` never runs. Every scrub commit
  therefore writes `value - step` with `partial` first and then the real value — which is what
  GrapesJS' own `InputNumber.upIncrement` does, for the same reason.
- **A gesture must read its base from the property, not from its props.** The panel re-renders on a
  *debounced* `style:custom`, so two arrow presses in quick succession would otherwise both measure
  from the same stale snapshot and the second would undo the first. Caught exactly that way:
  up-then-down landed on 9px.
- **`PropertyComposite.clear()` drops its `opts`**, so `{ partial: true }` is ignored there.
- **A combined shorthand cannot lose one side.** Clearing `margin-top` inside a non-detached
  `margin` makes it the child's *default* (`0`) rather than removing it, because
  `getStyleFromProps` rebuilds all four through `__getFullValue({ withDefault: 1 })`. That is
  inherent to writing a shorthand and is not a bug this ADR fixes.
- **Testing this needs jsdom, not a headless editor.** `PropertyNumber.parseValue` reaches through
  `this.input`, which `initialize` only builds `if (hasWin())` — so a headless editor cannot parse a
  numeric value at all, and the clear bug is invisible there.
- **The field takes no editor dependency.** `useEditor` and `useEditorMaybe` both throw outside
  `EditorInstanceProvider`, so the raw writer is injected. The field is drivable by a bare
  `Property`, which is what makes it testable at all.

## Alternatives rejected

- **Keeping the unit dropdown.** It is more discoverable, and that is its only advantage; free text
  expresses everything CSS can and the dropdown expresses only what GrapesJS knows about. The
  discoverability is bought back cheaply: the handle's tooltip lists the property's legal units, and
  a bare number keeps the unit it already had.
- **Bypassing GrapesJS' parser entirely** and writing every value raw. Simpler for a day, and it
  gives up the unit model, min/max, and the breakpoint machinery that reads the Property.
- **Fixing the sync effect and leaving the value single-valued.** It would have stopped the input
  fighting the typist without fixing the actual conflation, so clearing would still have looked like
  nothing happened whenever a wider breakpoint held a value.
